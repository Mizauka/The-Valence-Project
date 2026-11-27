<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { VlEmptyState, VlIcon, VlSegmentedControl, type SegmentOption } from '@valance-ui/vue'
import {
  evalEffectCourseAt,
  formatDoseAmount,
  getEffectCurveSegments,
  getEffectPhase,
  type EffectDoseEvent,
  type EffectPhase,
} from '../../engine'
import { engineRevision } from '../../services/engineStore'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useSubstanceColors, resolveSubstanceColorKey } from '../../composables/useSubstanceColors'
import { formatCompactDateTime } from '../../composables/useDateTime'
import {
  buildTimeAxisTicks,
  decimateVisibleIndices,
  formatDurationCompact,
} from './chartMath'
import {
  getDrugPrimaryName,
  getLocalizedEffectPhaseLabel,
  getLocalizedRouteLabel,
  useTvpI18n,
} from '../../i18n'

export type EffectWindow = 'day' | '48h' | 'week' | 'all'

const { t, locale } = useTvpI18n()

const windowOptions = computed<SegmentOption<EffectWindow>[]>(() => [
  { value: 'day', label: t.value.effectChart.windows.day },
  { value: '48h', label: t.value.effectChart.windows.h48 },
  { value: 'week', label: t.value.effectChart.windows.week },
  { value: 'all', label: t.value.effectChart.windows.all },
])

const eff = useEffectSimulation()
const { allDrugs } = useDrugLibrary()
const { isMobile, openAddDoseTab } = useWorkbench()
const { colorMap, getSubstanceColor } = useSubstanceColors()
const toast = useToast()

const chartHostRef = ref<HTMLElement | null>(null)
const scrubberRef = ref<HTMLElement | null>(null)

const chartWidth = ref(720)
const chartHeight = ref(210)
const timeWindow = ref<EffectWindow>('day')
const hiddenDrugs = ref<Set<string>>(new Set())
const exportMenuOpen = ref(false)

const customRange = ref<[number, number] | null>(null)
const hoverTimeH = ref<number | null>(null)
const isPanning = ref(false)

let panStartX = 0
let panStartRange: [number, number] = [0, 1]
let pinchStartDist = 0
let pinchStartRange: [number, number] = [0, 1]

type ScrubMode = 'none' | 'pan' | 'left' | 'right'
const scrubMode = ref<ScrubMode>('none')
let scrubStartX = 0
let scrubStartRange: [number, number] = [0, 1]

const nowMs = ref(Date.now())
let nowTimer: number | null = null
let resizeObserver: ResizeObserver | null = null

const pad = computed(() =>
  isMobile.value
    ? { left: 48, right: 14, top: 26, bottom: 24 }
    : { left: 56, right: 20, top: 28, bottom: 26 },
)

const plotW = computed(() => Math.max(120, chartWidth.value - pad.value.left - pad.value.right))
const plotH = computed(() => Math.max(96, chartHeight.value - pad.value.top - pad.value.bottom))

const fullExtent = computed<[number, number]>(() => {
  const list = eff.effectSeries.value
  const nowH = nowMs.value / 3_600_000
  if (!list.length) return [nowH - 6, nowH + 18]
  let minH = Infinity
  let maxH = -Infinity
  for (const s of list) {
    if (s.timeH.length > 0) {
      if (s.timeH[0]! < minH) minH = s.timeH[0]!
      const last = s.timeH[s.timeH.length - 1]!
      if (last > maxH) maxH = last
    }
  }
  if (!Number.isFinite(minH) || !Number.isFinite(maxH) || maxH <= minH) {
    return [nowH - 6, nowH + 18]
  }
  return [minH, maxH]
})

const presetRange = computed<[number, number]>(() => {
  const nowH = nowMs.value / 3_600_000
  const [fMin, fMax] = fullExtent.value
  switch (timeWindow.value) {
    case 'day': return [nowH - 6, nowH + 18]
    case '48h': return [nowH - 12, nowH + 36]
    case 'week': return [nowH - 72, nowH + 168]
    case 'all': return [fMin, fMax]
  }
})

const viewRange = computed<[number, number]>(() => customRange.value ?? presetRange.value)
const isZoomed = computed(() => customRange.value !== null)

watch(timeWindow, () => {
  customRange.value = null
})

watch(engineRevision, () => {
  nowMs.value = Date.now()
  hoverTimeH.value = null
  nextTick(() => measureHost())
})

watch(
  () => eff.effectSeries.value.length,
  (nextLen, prevLen) => {
    if (nextLen > 0 && (prevLen === 0 || prevLen === undefined)) {
      customRange.value = null
      const [fMin, fMax] = fullExtent.value
      const [pMin, pMax] = presetRange.value
      if (fMax < pMin || fMin > pMax) {
        timeWindow.value = 'all'
      }
    }
  },
  { immediate: true },
)

const coloredSeries = computed(() => {
  const _colorsRef = colorMap.value
  void _colorsRef
  const drugMap = new Map(allDrugs.value.map(d => [d.drug_id, d]))
  return eff.effectSeries.value.map(s => {
    const drug = drugMap.get(s.drugId)
    const colorKey = resolveSubstanceColorKey({
      groupId: drug?.group_id || undefined,
      drugId: s.drugId,
      name: s.name,
    })
    return {
      ...s,
      color: getSubstanceColor(colorKey),
      hidden: hiddenDrugs.value.has(s.drugId),
    }
  })
})

const tooltipStyle = computed(() => {
  if (hoverX.value === null) return {}
  const placeLeft = hoverX.value > chartWidth.value * 0.54
  return placeLeft
    ? {
        right: `${Math.max(8, chartWidth.value - hoverX.value + 10)}px`,
        top: `${pad.value.top + 4}px`,
      }
    : {
        left: `${Math.max(pad.value.left + 6, hoverX.value + 10)}px`,
        top: `${pad.value.top + 4}px`,
      }
})

// ─── Coordinate Mapping & Exact Bezier Path Generation ────────────

function mapX(timeH: number, range = viewRange.value): number {
  const [minH, maxH] = range
  const span = Math.max(1e-6, maxH - minH)
  return pad.value.left + ((timeH - minH) / span) * plotW.value
}

function mapY(intensity: number): number {
  const clamped = Math.max(0, Math.min(1.06, intensity))
  return pad.value.top + plotH.value * (1 - clamped)
}

/**
 * Exact journal.mahiro.uk piecewise cubic Bezier SVG stroke path for a single dose wave.
 */
function buildDoseBezierLinePath(dose: EffectDoseEvent, range = viewRange.value): string {
  const seg = getEffectCurveSegments(dose.timeH, dose.course)
  const x0 = mapX(seg.t0, range)
  const y0 = mapY(0)
  const xOn = mapX(seg.tOnset, range)
  const yOn = mapY(0.01)
  const c1x = mapX(seg.tComeupC1[0], range)
  const c1y = mapY(seg.tComeupC1[1])
  const c2x = mapX(seg.tComeupC2[0], range)
  const c2y = mapY(seg.tComeupC2[1])
  const xPs = mapX(seg.tPeakStart, range)
  const yPk = mapY(seg.ceiling)
  const xPe = mapX(seg.tPeakEnd, range)
  const o1x = mapX(seg.tOffsetC1[0], range)
  const o1y = mapY(seg.tOffsetC1[1])
  const o2x = mapX(seg.tOffsetC2[0], range)
  const o2y = mapY(seg.tOffsetC2[1])
  const xOv = mapX(seg.tOver, range)

  return (
    `M${x0.toFixed(1)},${y0.toFixed(1)} ` +
    `L${xOn.toFixed(1)},${yOn.toFixed(1)} ` +
    `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${xPs.toFixed(1)},${yPk.toFixed(1)} ` +
    `L${xPe.toFixed(1)},${yPk.toFixed(1)} ` +
    `C${o1x.toFixed(1)},${o1y.toFixed(1)} ${o2x.toFixed(1)},${o2y.toFixed(1)} ${xOv.toFixed(1)},${y0.toFixed(1)}`
  )
}

function buildDoseBezierAreaPath(dose: EffectDoseEvent, range = viewRange.value): string {
  return `${buildDoseBezierLinePath(dose, range)} Z`
}

function buildCombinedLinePath(timeH: readonly number[], vals: readonly number[], range = viewRange.value): string {
  const indices = decimateVisibleIndices(timeH, vals, range, plotW.value)
  if (!indices.length) return ''
  let d = ''
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]!
    const x = mapX(timeH[i]!, range).toFixed(1)
    const y = mapY(vals[i]!).toFixed(1)
    d += k === 0 ? `M${x},${y}` : `L${x},${y}`
  }
  return d
}

function visibleDosesForSeries(doses: readonly EffectDoseEvent[]): EffectDoseEvent[] {
  const [minH, maxH] = viewRange.value
  const margin = (maxH - minH) * 0.15
  const filtered = doses.filter(d => d.timeH + d.course.overH >= minH - margin && d.timeH <= maxH + margin)
  return filtered.length > 60 ? [] : filtered
}

// ─── Axes & Markers ───────────────────────────────────────────────

const yTicks = computed(() => [
  { val: 0, label: '0%', y: mapY(0) },
  { val: 0.25, label: '25%', y: mapY(0.25) },
  { val: 0.5, label: '50%', y: mapY(0.5) },
  { val: 0.75, label: '75%', y: mapY(0.75) },
  { val: 1.0, label: '100%', y: mapY(1.0) },
])

const xTicks = computed(() => {
  const [minH, maxH] = viewRange.value
  return buildTimeAxisTicks(minH, maxH, pad.value.left, plotW.value, isMobile.value, t.value.valenceChart.monthTick)
})

const nowX = computed(() => {
  const nowH = nowMs.value / 3_600_000
  const [minH, maxH] = viewRange.value
  if (nowH < minH || nowH > maxH) return null
  return mapX(nowH)
})

// ─── Crosshair / Subjective Phase Telemetry Readout ────────────────

const activeInspectTimeH = computed(() => hoverTimeH.value ?? nowMs.value / 3_600_000)

const telemetryItems = computed(() => {
  const inspectT = activeInspectTimeH.value
  return coloredSeries.value
    .filter(s => !s.hidden)
    .map(s => {
      let survival = 1.0
      let activeDose: EffectDoseEvent | null = null
      for (const d of s.doses) {
        const tau = inspectT - d.timeH
        if (tau >= 0 && tau <= d.course.overH) {
          const v = evalEffectCourseAt(tau, d.course)
          survival *= 1 - Math.min(1, v)
          activeDose = d
        }
      }
      const intensity = Math.min(1, Math.max(0, 1 - survival))

      const fallbackDose = s.doses[s.doses.length - 1]
      let phase: EffectPhase = 'over'
      let etaText = ''
      const refDose = activeDose ?? fallbackDose
      if (refDose) {
        const tau = inspectT - refDose.timeH
        phase = getEffectPhase(tau, refDose.course)
        if (tau < 0) {
          etaText = t.value.effectChart.etaOnset(formatDurationCompact(-tau, locale.value))
        } else if (tau < refDose.course.peakStartH) {
          etaText = t.value.effectChart.etaPeak(formatDurationCompact(refDose.course.peakStartH - tau, locale.value))
        } else if (tau < refDose.course.overH) {
          etaText = t.value.effectChart.etaOver(formatDurationCompact(refDose.course.overH - tau, locale.value))
        }
      }

      return {
        drugId: s.drugId,
        name: getDrugPrimaryName({ drugId: s.drugId, name: s.name, zhName: s.zhName }, locale.value),
        color: s.color,
        intensity,
        pct: Math.round(intensity * 100),
        phase,
        phaseLabel: getLocalizedEffectPhaseLabel(phase, locale.value),
        etaText,
        routeLabel: refDose ? getLocalizedRouteLabel(refDose.route, locale.value) : '',
        y: mapY(intensity),
      }
    })
})

const hoverX = computed(() => {
  if (hoverTimeH.value === null) return null
  const [minH, maxH] = viewRange.value
  if (hoverTimeH.value < minH || hoverTimeH.value > maxH) return null
  return mapX(hoverTimeH.value)
})

// ─── Mini-Scrubber Geometry ───────────────────────────────────────

const scrubberPreviewPath = computed(() => {
  const first = coloredSeries.value.find(s => !s.hidden) ?? coloredSeries.value[0]
  if (!first || first.timeH.length < 2) return ''
  const [fMin, fMax] = fullExtent.value
  const span = Math.max(1e-6, fMax - fMin)
  const w = Math.max(100, chartWidth.value - 24)
  const h = 16
  const stride = Math.max(1, Math.floor(first.timeH.length / 180))
  let d = ''
  for (let i = 0; i < first.timeH.length; i += stride) {
    const x = (((first.timeH[i]! - fMin) / span) * w).toFixed(1)
    const y = (h - first.intensity[i]! * (h - 4) - 2).toFixed(1)
    d += i === 0 ? `M${x},${y}` : `L${x},${y}`
  }
  return d
})

const scrubberBox = computed(() => {
  const [fMin, fMax] = fullExtent.value
  const [vMin, vMax] = viewRange.value
  const span = Math.max(1e-6, fMax - fMin)
  const leftPct = Math.max(0, Math.min(1, (vMin - fMin) / span)) * 100
  const rightPct = Math.max(0, Math.min(1, (vMax - fMin) / span)) * 100
  return {
    left: `${leftPct}%`,
    width: `${Math.max(4, rightPct - leftPct)}%`,
  }
})

// ─── Pointer / Wheel / Touch Interactions ─────────────────────────

function clientXToTimeH(clientX: number): number | null {
  const host = chartHostRef.value
  if (!host) return null
  const rect = host.getBoundingClientRect()
  const relX = clientX - rect.left - pad.value.left
  const frac = Math.max(0, Math.min(1, relX / plotW.value))
  const [minH, maxH] = viewRange.value
  return minH + frac * (maxH - minH)
}

function onPlotPointerMove(e: PointerEvent) {
  if (isPanning.value) {
    const dx = e.clientX - panStartX
    const [sMin, sMax] = panStartRange
    const shiftH = -(dx / plotW.value) * (sMax - sMin)
    customRange.value = [sMin + shiftH, sMax + shiftH]
    return
  }
  hoverTimeH.value = clientXToTimeH(e.clientX)
}

function onPlotPointerLeave() {
  if (!isPanning.value) hoverTimeH.value = null
}

function onPlotPointerDown(e: PointerEvent) {
  if (e.button !== 0 || !coloredSeries.value.length) return
  if (e.pointerType === 'touch') {
    hoverTimeH.value = clientXToTimeH(e.clientX)
    return
  }
  isPanning.value = true
  panStartX = e.clientX
  panStartRange = [...viewRange.value] as [number, number]
  ;(e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId)
}

function onPlotPointerUp() {
  isPanning.value = false
}

function onPlotWheel(e: WheelEvent) {
  if (!coloredSeries.value.length) return
  e.preventDefault()
  const anchorH = clientXToTimeH(e.clientX) ?? (viewRange.value[0] + viewRange.value[1]) / 2
  const [minH, maxH] = viewRange.value
  const span = maxH - minH
  const zoomFactor = e.deltaY > 0 ? 1.18 : 1 / 1.18
  const nextSpan = Math.max(2, Math.min(24 * 60, span * zoomFactor))
  const frac = (anchorH - minH) / Math.max(1e-6, span)
  const nextMin = anchorH - frac * nextSpan
  customRange.value = [nextMin, nextMin + nextSpan]
}

function onTouchStart(e: TouchEvent) {
  if (e.touches.length === 2) {
    e.preventDefault()
    pinchStartDist = Math.abs(e.touches[0]!.clientX - e.touches[1]!.clientX)
    pinchStartRange = [...viewRange.value] as [number, number]
  } else if (e.touches.length === 1) {
    hoverTimeH.value = clientXToTimeH(e.touches[0]!.clientX)
  }
}

function onTouchMove(e: TouchEvent) {
  if (e.touches.length === 2 && pinchStartDist > 10) {
    e.preventDefault()
    const dist = Math.abs(e.touches[0]!.clientX - e.touches[1]!.clientX)
    const scale = pinchStartDist / Math.max(10, dist)
    const [sMin, sMax] = pinchStartRange
    const mid = (sMin + sMax) / 2
    const nextSpan = Math.max(2, Math.min(24 * 60, (sMax - sMin) * scale))
    customRange.value = [mid - nextSpan / 2, mid + nextSpan / 2]
  } else if (e.touches.length === 1) {
    hoverTimeH.value = clientXToTimeH(e.touches[0]!.clientX)
  }
}

function onTouchEnd(e: TouchEvent) {
  pinchStartDist = 0
  if (e.touches.length === 0) {
    hoverTimeH.value = null
  }
}

function resetZoom() {
  customRange.value = null
}

function startScrub(mode: ScrubMode, e: PointerEvent) {
  e.preventDefault()
  e.stopPropagation()
  scrubMode.value = mode
  scrubStartX = e.clientX
  scrubStartRange = [...viewRange.value] as [number, number]
  window.addEventListener('pointermove', onScrubMove)
  window.addEventListener('pointerup', stopScrub)
  window.addEventListener('pointercancel', stopScrub)
}

function onScrubMove(e: PointerEvent) {
  if (scrubMode.value === 'none' || !scrubberRef.value) return
  const rect = scrubberRef.value.getBoundingClientRect()
  const [fMin, fMax] = fullExtent.value
  const fullSpan = Math.max(1, fMax - fMin)
  const deltaH = ((e.clientX - scrubStartX) / Math.max(1, rect.width)) * fullSpan
  const [sMin, sMax] = scrubStartRange

  if (scrubMode.value === 'pan') {
    const w = sMax - sMin
    const nextMin = Math.max(fMin, Math.min(fMax - w, sMin + deltaH))
    customRange.value = [nextMin, nextMin + w]
  } else if (scrubMode.value === 'left') {
    const nextMin = Math.max(fMin, Math.min(sMax - 2, sMin + deltaH))
    customRange.value = [nextMin, sMax]
  } else if (scrubMode.value === 'right') {
    const nextMax = Math.min(fMax, Math.max(sMin + 2, sMax + deltaH))
    customRange.value = [sMin, nextMax]
  }
}

function stopScrub() {
  scrubMode.value = 'none'
  window.removeEventListener('pointermove', onScrubMove)
  window.removeEventListener('pointerup', stopScrub)
  window.removeEventListener('pointercancel', stopScrub)
}

function toggleDrug(drugId: string) {
  const next = new Set(hiddenDrugs.value)
  if (next.has(drugId)) next.delete(drugId)
  else next.add(drugId)
  hiddenDrugs.value = next
}

async function handleRefresh() {
  nowMs.value = Date.now()
  await eff.simulateEffects(true)
  toast.success(t.value.effectChart.refreshedToast)
}

function exportEffects(format: 'csv' | 'json') {
  exportMenuOpen.value = false
  const list = eff.effectSeries.value
  if (!list.length) {
    toast.error(t.value.effectChart.noDataExportToast)
    return
  }
  const stamp = new Date().toISOString().slice(0, 10)
  let content = ''
  let mime = 'application/json;charset=utf-8'

  if (format === 'json') {
    content = JSON.stringify(list, null, 2)
  } else {
    mime = 'text/csv;charset=utf-8'
    const lines = ['drug_id,name,iso_time,time_h,perceived_intensity_pct']
    for (const s of list) {
      for (let i = 0; i < s.timeH.length; i++) {
        const th = s.timeH[i]!
        lines.push(`${s.drugId},"${s.name}",${new Date(th * 3_600_000).toISOString()},${th.toFixed(4)},${(s.intensity[i]! * 100).toFixed(2)}`)
      }
    }
    content = lines.join('\n')
  }

  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `valence-effects-${stamp}.${format}`
  a.click()
  URL.revokeObjectURL(url)
  toast.success(t.value.effectChart.exportedToast(format.toUpperCase()))
}

function measureHost() {
  const el = chartHostRef.value
  if (!el) return
  if (el.clientWidth > 0) chartWidth.value = el.clientWidth
  if (el.clientHeight > 0) chartHeight.value = el.clientHeight
}

onMounted(() => {
  measureHost()
  if (typeof ResizeObserver !== 'undefined' && chartHostRef.value) {
    resizeObserver = new ResizeObserver(measureHost)
    resizeObserver.observe(chartHostRef.value)
  }
  nowTimer = window.setInterval(() => {
    nowMs.value = Date.now()
  }, 30_000)
})

onBeforeUnmount(() => {
  stopScrub()
  resizeObserver?.disconnect()
  if (nowTimer !== null) clearInterval(nowTimer)
})
</script>

<template>
  <section class="vchart-root echart-root shape-rect" data-chart-interactive>
    <div class="vchart-toolbar shape-rect">
      <div class="toolbar-left">
        <span class="kind-chip shape-pill">{{ t.effectChart.chip }}</span>
        <VlSegmentedControl
          v-model="timeWindow"
          :options="windowOptions"
          size="md"
          surface="activity"
          :aria-label="t.effectChart.timeRangeAria"
        />
      </div>

      <div class="toolbar-right">
        <button
          v-if="isZoomed"
          type="button"
          class="toolbar-pill shape-pill"
          :title="t.effectChart.resetViewTitle"
          @click="resetZoom"
        >
          <VlIcon name="reset" :size="12" />
          <span>{{ t.effectChart.resetView }}</span>
        </button>

        <button
          type="button"
          class="toolbar-icon-btn"
          :title="t.effectChart.refreshTitle"
          @click="handleRefresh"
        >
          <VlIcon name="refresh" :size="14" />
        </button>

        <div class="export-wrap">
          <button
            type="button"
            class="toolbar-icon-btn"
            :class="{ active: exportMenuOpen }"
            :title="t.effectChart.exportTitle"
            @click="exportMenuOpen = !exportMenuOpen"
          >
            <VlIcon name="download" :size="14" />
          </button>

          <div v-if="exportMenuOpen" class="export-popover shape-rect">
            <button type="button" class="export-item shape-rect" @click="exportEffects('csv')">{{ t.effectChart.exportCsv }}</button>
            <button type="button" class="export-item shape-rect" @click="exportEffects('json')">{{ t.effectChart.exportJson }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Interactive Flat Geometric SVG Stage -->
    <div
      ref="chartHostRef"
      class="vchart-stage shape-rect"
      :class="{ panning: isPanning, mobile: isMobile, empty: coloredSeries.length === 0 }"
      @pointermove="onPlotPointerMove"
      @pointerleave="onPlotPointerLeave"
      @pointerdown="onPlotPointerDown"
      @pointerup="onPlotPointerUp"
      @pointercancel="onPlotPointerUp"
      @wheel="onPlotWheel"
      @dblclick="resetZoom"
      @touchstart="onTouchStart"
      @touchmove="onTouchMove"
      @touchend="onTouchEnd"
    >
      <svg
        v-if="coloredSeries.length > 0"
        class="vchart-svg"
        :width="chartWidth"
        :height="chartHeight"
        :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
      >
        <defs>
          <clipPath id="effect-plot-clip">
            <rect :x="pad.left" :y="pad.top - 4" :width="plotW" :height="plotH + 8" />
          </clipPath>
        </defs>

        <text :x="pad.left - 8" y="14" text-anchor="end" class="axis-unit-text">
          {{ t.effectChart.yAxisLabel }}
        </text>

        <!-- Horizontal Reference Gridlines -->
        <g>
          <template v-for="tick in yTicks" :key="tick.val">
            <line
              :x1="pad.left"
              :x2="pad.left + plotW"
              :y1="tick.y"
              :y2="tick.y"
              :class="tick.val === 0 ? 'axis-baseline' : 'axis-gridline'"
            />
            <text
              :x="pad.left - 8"
              :y="tick.y + 3.5"
              text-anchor="end"
              class="axis-tick-text"
            >
              {{ tick.label }}
            </text>
          </template>
        </g>

        <!-- X-Axis Time Ticks -->
        <g>
          <template v-for="xt in xTicks" :key="xt.timeH">
            <line
              :x1="xt.x"
              :x2="xt.x"
              :y1="pad.top + plotH"
              :y2="pad.top + plotH + 4"
              class="axis-tick-mark"
            />
            <text
              :x="xt.x"
              :y="pad.top + plotH + 17"
              text-anchor="middle"
              :class="['axis-tick-text', { major: xt.isMajor }]"
            >
              {{ xt.label }}
            </text>
          </template>
        </g>

        <!-- Clipped Effect Curves & Markers -->
        <g clip-path="url(#effect-plot-clip)">
          <template v-for="s in coloredSeries" :key="s.drugId">
            <template v-if="!s.hidden">
              <!-- Individual Dose Piecewise Cubic Bezier Waves (matching journal.mahiro.uk N(E)) -->
              <template v-for="d in visibleDosesForSeries(s.doses)" :key="d.doseId">
                <path
                  :d="buildDoseBezierAreaPath(d)"
                  :fill="s.color"
                  fill-opacity="0.12"
                />
                <path
                  v-if="s.doses.length > 1"
                  :d="buildDoseBezierLinePath(d)"
                  fill="none"
                  :stroke="s.color"
                  stroke-width="1.25"
                  stroke-opacity="0.48"
                  stroke-dasharray="3 3"
                />
                <circle
                  :cx="mapX(d.timeH)"
                  :cy="mapY(0)"
                  r="4"
                  fill="var(--bg-base)"
                  :stroke="s.color"
                  stroke-width="2"
                >
                  <title>{{ getDrugPrimaryName({ drugId: s.drugId, name: s.name, zhName: s.zhName }, locale) }} {{ formatDoseAmount(d.doseAmount) }} {{ d.displayUnit }} ({{ getLocalizedRouteLabel(d.route, locale) }})</title>
                </circle>
              </template>

              <!-- Primary Combined Substance Subjective Envelope Curve -->
              <path
                v-if="s.doses.length === 1 && visibleDosesForSeries(s.doses).length === 1"
                :d="buildDoseBezierLinePath(s.doses[0]!)"
                fill="none"
                :stroke="s.color"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                v-else
                :d="buildCombinedLinePath(s.timeH, s.intensity)"
                fill="none"
                :stroke="s.color"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </template>
          </template>

          <!-- Vertical "Now" Marker Line -->
          <line
            v-if="nowX !== null"
            :x1="nowX"
            :x2="nowX"
            :y1="pad.top"
            :y2="pad.top + plotH"
            class="now-line"
          />

          <!-- Crosshair Hairline & Active Curve Nodes -->
          <g v-if="hoverX !== null">
            <line
              :x1="hoverX"
              :x2="hoverX"
              :y1="pad.top"
              :y2="pad.top + plotH"
              class="crosshair-line"
            />
            <circle
              v-for="item in telemetryItems"
              :key="`enode-${item.drugId}`"
              :cx="hoverX"
              :cy="item.y"
              r="4.5"
              :fill="item.color"
              stroke="var(--bg-base)"
              stroke-width="2"
            />
          </g>
        </g>

        <g v-if="nowX !== null" :transform="`translate(${Math.min(pad.left + plotW - 24, Math.max(pad.left + 24, nowX))}, ${pad.top - 10})`">
          <rect x="-18" y="-9" width="36" height="17" rx="8.5" class="now-pill-bg" />
          <text x="0" y="3" text-anchor="middle" class="now-pill-text">{{ t.effectChart.nowLabel }}</text>
        </g>
      </svg>

      <!-- Transparent Floating Hover / Scrub Tooltip -->
      <div
        v-if="hoverX !== null && hoverTimeH !== null && telemetryItems.length > 0"
        class="hover-tooltip shape-rect"
        :style="tooltipStyle"
      >
        <div class="tooltip-time">{{ formatCompactDateTime(hoverTimeH * 3_600_000) }}</div>
        <div v-for="item in telemetryItems" :key="`etip-${item.drugId}`" class="tooltip-row">
          <span class="tooltip-dot shape-circle" :style="{ backgroundColor: item.color }" />
          <span class="tooltip-name">{{ item.name }}</span>
          <span class="phase-pill shape-pill" :data-phase="item.phase">{{ item.phaseLabel }}</span>
          <strong class="tooltip-val">{{ item.pct }}%</strong>
        </div>
      </div>

      <VlEmptyState
        v-else
        compact
        shape="flower"
        :morph-shapes="['flower', 'clover-4', 'cookie-7']"
        icon="sparkles"
        :title="t.effectChart.emptyTitle"
        :description="t.effectChart.emptyDesc"
        :cta-label="t.effectChart.emptyCta"
        cta-icon="plus"
        @action="openAddDoseTab()"
      />
    </div>

    <!-- Overview Mini-Scrubber -->
    <div
      v-if="coloredSeries.length > 0"
      ref="scrubberRef"
      class="vchart-scrubber shape-rect"
      :title="t.effectChart.scrubberTitle"
    >
      <svg class="scrubber-svg" preserveAspectRatio="none" :viewBox="`0 0 ${Math.max(100, chartWidth - 24)} 16`">
        <path :d="scrubberPreviewPath" fill="none" stroke="var(--text-muted)" stroke-opacity="0.45" stroke-width="1.25" />
      </svg>

      <div
        class="scrubber-window shape-rect"
        :class="{ dragging: scrubMode !== 'none' }"
        :style="scrubberBox"
        @pointerdown="startScrub('pan', $event)"
      >
        <span class="scrubber-handle left" @pointerdown="startScrub('left', $event)" />
        <span class="scrubber-handle right" @pointerdown="startScrub('right', $event)" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.vchart-root {
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  user-select: none;
  overflow: visible;
}

.vchart-toolbar {
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px var(--pane-pad);
  border-bottom: 1px solid var(--divider-hairline);
  flex-wrap: wrap;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.kind-chip {
  height: 24px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  font-size: var(--ui-font-xs);
  font-weight: 800;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  white-space: nowrap;
  flex-shrink: 0;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.toolbar-pill {
  height: 28px;
  padding: 0 11px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.toolbar-icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 0px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  transition: border-radius 0.22s var(--ease-decel), background-color 0.14s var(--ease-decel), color 0.14s var(--ease-decel);
}

@media (hover: hover) and (pointer: fine) {
  .toolbar-icon-btn:hover {
    border-radius: 14px;
    background-color: var(--accent-secondary);
    color: var(--accent-secondary-ink);
  }
}

.toolbar-icon-btn.active {
  border-radius: 14px;
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

.export-wrap {
  position: relative;
}

.export-popover {
  position: absolute;
  right: 0;
  top: 34px;
  z-index: 60;
  min-width: 140px;
  background-color: var(--bg-elevated);
  border: 1px solid var(--divider-strong);
  display: flex;
  flex-direction: column;
}

.export-item {
  height: 32px;
  padding: 0 12px;
  text-align: left;
  font-size: var(--ui-font-md);
  font-weight: 600;
  color: var(--text-primary);
}

@media (hover: hover) and (pointer: fine) {
  .export-item:hover {
    background-color: var(--accent-secondary-soft);
    color: var(--accent-secondary-text);
  }
}

.telemetry-bar {
  min-height: 32px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px var(--pane-pad);
  background-color: var(--bg-activity);
  border-bottom: 1px solid var(--divider-hairline);
  flex-wrap: nowrap;
  overflow: hidden;
}

.telemetry-time {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 22px;
  min-width: 96px;
  padding: 0 8px;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background-color: var(--bg-elevated);
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.telemetry-time.scrubbing {
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

.telemetry-dot {
  width: 6px;
  height: 6px;
  background-color: var(--accent-secondary);
  flex-shrink: 0;
}

.telemetry-time.scrubbing .telemetry-dot {
  background-color: var(--accent-secondary-ink);
}

.telemetry-values {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.telemetry-values::-webkit-scrollbar {
  display: none;
}

.telemetry-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 214px;
  font-size: var(--ui-font-md);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
}

.item-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
}

.item-name {
  font-weight: 700;
  color: var(--text-secondary);
  white-space: nowrap;
}

.phase-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 58px;
  font-size: var(--ui-font-xs);
  font-weight: 800;
  padding: 1px 7px;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.phase-pill[data-phase='peak'] {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.phase-pill[data-phase='comeup'],
.phase-pill[data-phase='onset'] {
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.item-num {
  display: inline-block;
  min-width: 34px;
  text-align: right;
  font-weight: 800;
  color: var(--text-primary);
}

.item-eta {
  display: inline-block;
  min-width: 64px;
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  white-space: nowrap;
}

@media (max-width: 640px) {
  .telemetry-time {
    min-width: 86px;
    padding: 0 6px;
  }

  .telemetry-item {
    min-width: 196px;
    font-size: var(--ui-font-sm);
  }

  .phase-pill {
    min-width: 54px;
    padding: 1px 6px;
  }
}

.vchart-stage {
  position: relative;
  width: 100%;
  height: 210px;
  background-color: var(--bg-base);
  cursor: crosshair;
  touch-action: none;
  overflow: hidden;
}

.vchart-stage.mobile {
  height: 168px;
  touch-action: pan-y;
}

.vchart-stage.empty {
  height: auto;
  min-height: 168px;
}

.vchart-stage.panning {
  cursor: grabbing;
}

.hover-tooltip {
  position: absolute;
  z-index: 30;
  pointer-events: none;
  padding: 6px 9px;
  min-width: 146px;
  max-width: 240px;
  background-color: color-mix(in srgb, var(--bg-base) 74%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid var(--divider-strong);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tooltip-time {
  font-size: var(--ui-font-xs);
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  border-bottom: 1px solid var(--divider-hairline);
  padding-bottom: 2px;
  margin-bottom: 1px;
}

.tooltip-row {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.tooltip-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
}

.tooltip-name {
  font-weight: 700;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 84px;
}

.tooltip-val {
  margin-left: auto;
  font-weight: 800;
  color: var(--text-primary);
}

.vchart-svg {
  display: block;
  width: 100%;
  height: 100%;
}

.axis-unit-text {
  font-size: 11px;
  font-weight: 700;
  fill: var(--text-muted);
}

.axis-gridline {
  stroke: var(--divider-hairline);
  stroke-width: 1;
}

.axis-baseline {
  stroke: var(--divider-strong);
  stroke-width: 1.25;
}

.axis-tick-mark {
  stroke: var(--divider-strong);
  stroke-width: 1;
}

.axis-tick-text {
  font-size: 11px;
  fill: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.axis-tick-text.major {
  fill: var(--text-primary);
  font-weight: 700;
}

.now-line {
  stroke: var(--accent-primary);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.now-pill-bg {
  fill: var(--accent-primary);
}

.now-pill-text {
  font-size: 10px;
  font-weight: 800;
  fill: var(--accent-primary-ink);
}

.crosshair-line {
  stroke: var(--text-secondary);
  stroke-width: 1;
  stroke-opacity: 0.65;
}

.vchart-scrubber {
  position: relative;
  height: 20px;
  margin: 0 var(--pane-pad);
  background-color: var(--bg-activity);
  border-top: 1px solid var(--divider-hairline);
  border-bottom: 1px solid var(--divider-hairline);
  overflow: hidden;
  touch-action: none;
}

.scrubber-svg {
  position: absolute;
  inset: 2px 0;
  width: 100%;
  height: 16px;
  pointer-events: none;
}

.scrubber-window {
  position: absolute;
  top: 0;
  bottom: 0;
  background-color: var(--accent-secondary-soft);
  opacity: 0.72;
  cursor: grab;
  border-top: 2px solid var(--accent-secondary);
  border-bottom: 2px solid var(--accent-secondary);
}

.scrubber-window.dragging {
  cursor: grabbing;
  opacity: 0.9;
}

.scrubber-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 8px;
  background-color: var(--accent-secondary);
  cursor: ew-resize;
}

.scrubber-handle.left { left: 0; }
.scrubber-handle.right { right: 0; }

.vchart-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px var(--pane-pad);
  flex-wrap: wrap;
}

.legend-pill {
  height: 24px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  background-color: var(--bg-chip);
  color: var(--text-primary);
}

.legend-pill.muted {
  opacity: 0.38;
}

.legend-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
}

.legend-cal {
  color: var(--accent-secondary-text);
  font-size: var(--ui-font-xs);
}

.legend-hint {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  margin-left: auto;
}
</style>
