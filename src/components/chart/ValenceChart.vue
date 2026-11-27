<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import {
  autoPickConcentrationUnit,
  convertConcentration,
  interpolateConcentration,
} from '../../engine'
import { engineRevision } from '../../services/engineStore'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useCalibration } from '../../composables/useCalibration'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useSubstanceColors, resolveSubstanceColorKey } from '../../composables/useSubstanceColors'
import { useAppPreferences } from '../../composables/useAppPreferences'
import { formatCompactDateTime } from '../../composables/useDateTime'
import { VlEmptyState, VlIcon, VlSegmentedControl, type SegmentOption } from '@valance-ui/vue'
import { getDrugPrimaryName, useTvpI18n } from '../../i18n'

export type TimeWindow = 'day' | 'week' | 'month' | 'all'

const { t, locale } = useTvpI18n()

const windowOptions = computed<SegmentOption<TimeWindow>[]>(() => [
  { value: 'day', label: t.value.valenceChart.windows.day },
  { value: 'week', label: t.value.valenceChart.windows.week },
  { value: 'month', label: t.value.valenceChart.windows.month },
  { value: 'all', label: t.value.valenceChart.windows.all },
])

const sim = useSimulation()
const eff = useEffectSimulation()
const { labResults } = useCalibration()
const { doses } = useDoseHistory()
const { allDrugs } = useDrugLibrary()
const { isMobile, openAddDoseTab } = useWorkbench()
const { colorMap, getSubstanceColor } = useSubstanceColors()
const { activeHrtTarget } = useAppPreferences()
const toast = useToast()

const chartHostRef = ref<HTMLElement | null>(null)
const scrubberRef = ref<HTMLElement | null>(null)

const chartWidth = ref(720)
const chartHeight = ref(240)
const timeWindow = ref<TimeWindow>('week')
const hiddenSeries = ref<Set<string>>(new Set())
const exportMenuOpen = ref(false)

// Viewport time bounds (epoch hours). Null means follow active preset `timeWindow`.
const customRange = ref<[number, number] | null>(null)

// Crosshair hover/scrub state (epoch hours)
const hoverTimeH = ref<number | null>(null)
const isPanning = ref(false)

let panStartX = 0
let panStartRange: [number, number] = [0, 1]
let pinchStartDist = 0
let pinchStartRange: [number, number] = [0, 1]

// Mini-scrubber drag state
type ScrubMode = 'none' | 'pan' | 'left' | 'right'
const scrubMode = ref<ScrubMode>('none')
let scrubStartX = 0
let scrubStartRange: [number, number] = [0, 1]

// Tick clock to keep "Now" marker fresh every minute
const nowMs = ref(Date.now())
let nowTimer: number | null = null
let resizeObserver: ResizeObserver | null = null

const pad = computed(() =>
  isMobile.value
    ? { left: 48, right: 12, top: 26, bottom: 24 }
    : { left: 58, right: 18, top: 26, bottom: 26 },
)

const plotW = computed(() => Math.max(120, chartWidth.value - pad.value.left - pad.value.right))
const plotH = computed(() => Math.max(120, chartHeight.value - pad.value.top - pad.value.bottom))

// ─── Full Data Extent & Active View Window ────────────────────────

const fullExtent = computed<[number, number]>(() => {
  const results = sim.rawResults.value
  const nowH = nowMs.value / 3_600_000
  if (!results.length) return [nowH - 24, nowH + 48]
  let minH = Infinity
  let maxH = -Infinity
  for (const r of results) {
    if (r.time_h.length > 0) {
      if (r.time_h[0]! < minH) minH = r.time_h[0]!
      const last = r.time_h[r.time_h.length - 1]!
      if (last > maxH) maxH = last
    }
  }
  if (!Number.isFinite(minH) || !Number.isFinite(maxH) || maxH <= minH) {
    return [nowH - 24, nowH + 48]
  }
  return [minH, maxH]
})

const presetRange = computed<[number, number]>(() => {
  const nowH = nowMs.value / 3_600_000
  const [fMin, fMax] = fullExtent.value
  if (timeWindow.value === 'all') return [fMin, fMax]
  switch (timeWindow.value) {
    case 'day': return [nowH - 24, nowH + 48]
    case 'week': return [nowH - 72, nowH + 168]
    case 'month': return [nowH - 240, nowH + 480]
  }
})

const viewRange = computed<[number, number]>(() => customRange.value ?? presetRange.value)
const isZoomed = computed(() => customRange.value !== null)

watch(timeWindow, () => {
  customRange.value = null
})

// Keep "Now" clock & viewport immediately synced on every dose/lab/weight mutation
watch(engineRevision, () => {
  nowMs.value = Date.now()
  hoverTimeH.value = null
  nextTick(() => measureHost())
})

watch(
  () => sim.rawResults.value.length,
  (nextLen, prevLen) => {
    if (nextLen > 0 && (prevLen === 0 || prevLen === undefined)) {
      customRange.value = null
      const [fMin, fMax] = fullExtent.value
      const [pMin, pMax] = presetRange.value
      // If newly added historical/future doses fall outside the current preset window, switch to 'all'
      if (fMax < pMin || fMin > pMax) {
        timeWindow.value = 'all'
      }
    }
  },
)

// ─── Normalized Series Preparation ────────────────────────────────

function arrayMax(arr: readonly number[]): number {
  let max = 0
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i]!
    if (v > max) max = v
  }
  return max
}

function niceCeil(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 100
  const mag = Math.pow(10, Math.floor(Math.log10(val)))
  const norm = val / mag
  const step =
    norm <= 1 ? 1 :
    norm <= 1.2 ? 1.2 :
    norm <= 1.5 ? 1.5 :
    norm <= 2 ? 2 :
    norm <= 2.5 ? 2.5 :
    norm <= 3 ? 3 :
    norm <= 4 ? 4 :
    norm <= 5 ? 5 :
    norm <= 6 ? 6 :
    norm <= 8 ? 8 : 10
  return step * mag
}

interface PreparedSeries {
  key: string
  name: string
  zhName?: string
  groupId: string
  color: string
  unit: string
  factor: number
  nativeUnit: string
  molecularWeight: number
  hidden: boolean
  hasCalibration: boolean
  timeH: readonly number[]
  raw: number[]
  calibrated: number[] | null
  ci68Low: number[] | null
  ci68High: number[] | null
  ci95Low: number[] | null
  ci95High: number[] | null
  labs: Array<{ id: string; timeH: number; value: number; rawText: string }>
}

const preparedData = computed(() => {
  const results = sim.rawResults.value
  const bands = sim.calibrationBands.value
  if (!results.length) {
    return { series: [] as PreparedSeries[], yMax: 100, anchorUnit: '' }
  }

  // Determine anchor from visible series (or all if all hidden)
  const visibleResults = results.filter(r => !hiddenSeries.value.has(r.drug_name))
  const pool = visibleResults.length > 0 ? visibleResults : results

  let anchorIdx = 0
  let anchorPeak = 0
  for (let i = 0; i < pool.length; i++) {
    const r = pool[i]!
    const band = bands.get(r.drug_name)
    const maxRaw = arrayMax(r.concentrations)
    const maxCi = band ? arrayMax(band.ci68_high) : 0
    const peak = Math.max(maxRaw, maxCi)
    if (peak > anchorPeak) {
      anchorPeak = peak
      anchorIdx = i
    }
  }

  const anchor = pool[anchorIdx]!
  const anchorPick = autoPickConcentrationUnit(anchorPeak, anchor.display_unit)
  let yMax = niceCeil(anchorPeak * anchorPick.factor * 1.14)

  const _colorsRef = colorMap.value
  void _colorsRef
  const list: PreparedSeries[] = results.map((r, idx) => {
    const colorKey = resolveSubstanceColorKey({ groupId: r.group_id, name: r.drug_name })
    const color = getSubstanceColor(colorKey)
    const band = bands.get(r.drug_name)
    const isHidden = hiddenSeries.value.has(r.drug_name)

    const nativePeak = Math.max(arrayMax(r.concentrations), band ? arrayMax(band.ci68_high) : 0)
    const pick =
      r.drug_name === anchor.drug_name
        ? anchorPick
        : autoPickConcentrationUnit(nativePeak, r.display_unit, yMax)

    const f = pick.factor
    const raw = r.concentrations.map(v => v * f)
    const calibrated = band && band.calibrated.length === r.time_h.length
      ? band.calibrated.map(v => v * f)
      : null
    const hasCi = Boolean(
      band &&
      band.ci95_high.some((hi, j) => Math.abs(hi - band.ci95_low[j]!) > 1e-6),
    )

    if (!isHidden) {
      const seriesMax = Math.max(
        arrayMax(raw),
        calibrated ? arrayMax(calibrated) : 0,
        hasCi && band ? arrayMax(band.ci68_high) * f : 0,
      )
      if (seriesMax * 1.14 > yMax) {
        yMax = niceCeil(seriesMax * 1.14)
      }
    }

    const matchingLabs = labResults.value
      .filter(lab => {
        if (!lab.group_id) return idx === 0
        const k = lab.group_id.trim().toLowerCase()
        return k === r.drug_name.toLowerCase() || k === r.group_id.toLowerCase()
      })
      .map(lab => {
        const nativeVal = convertConcentration(
          lab.conc_value,
          lab.unit,
          r.display_unit,
          r.molecular_weight,
        )
        return {
          id: lab.id,
          timeH: lab.time_h,
          value: nativeVal * f,
          rawText: `${lab.conc_value} ${lab.unit}`,
        }
      })

    return {
      key: r.drug_name,
      name: r.drug_name,
      ...(r.zh_name ? { zhName: r.zh_name } : {}),
      groupId: r.group_id,
      color,
      unit: pick.unit,
      factor: f,
      nativeUnit: r.display_unit,
      molecularWeight: r.molecular_weight,
      hidden: isHidden,
      hasCalibration: Boolean(calibrated),
      timeH: r.time_h,
      raw,
      calibrated,
      ci68Low: hasCi && band ? band.ci68_low.map(v => Math.max(0, v * f)) : null,
      ci68High: hasCi && band ? band.ci68_high.map(v => Math.max(0, v * f)) : null,
      ci95Low: hasCi && band ? band.ci95_low.map(v => Math.max(0, v * f)) : null,
      ci95High: hasCi && band ? band.ci95_high.map(v => Math.max(0, v * f)) : null,
      labs: matchingLabs,
    }
  })

  const activeVisible = list.filter(s => !s.hidden)
  const anchorUnit = activeVisible.length === 1 ? activeVisible[0]!.unit : ''

  return { series: list, yMax, anchorUnit }
})

const hrtTargetOverlay = computed(() => {
  const target = activeHrtTarget.value
  if (!target) return null
  const series = preparedData.value.series.find(
    s => !s.hidden && (s.groupId === target.groupId || s.name === target.groupId),
  )
  if (!series) return null
  const conv = (v: number) =>
    convertConcentration(v, target.unit, series.unit, series.molecularWeight)
  const b = target.bands
  const makeBand = (id: string, label: string, minV: number, maxV: number, fill: string) => {
    const yTop = mapY(conv(maxV))
    const yBot = mapY(conv(minV))
    return {
      id,
      label,
      y: Math.min(yTop, yBot),
      h: Math.max(0, Math.abs(yBot - yTop)),
      yTop,
      fill,
    }
  }
  return [
    makeBand('low', '低', b.lowMin, b.lowMax, '#0EA5E9'),
    makeBand('mid', '中', b.midMin, b.midMax, '#16A34A'),
    makeBand('high', '高', b.highMin, b.highMax, '#D97706'),
  ]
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

// ─── Coordinate Mapping & SVG Path Generators ─────────────────────

function mapX(timeH: number, range = viewRange.value): number {
  const [minH, maxH] = range
  const span = Math.max(1e-6, maxH - minH)
  return pad.value.left + ((timeH - minH) / span) * plotW.value
}

function mapY(val: number, maxVal = preparedData.value.yMax): number {
  const ratio = Math.max(0, Math.min(1.08, val / Math.max(1e-9, maxVal)))
  return pad.value.top + plotH.value * (1 - ratio)
}

/**
 * Lossless min-max bucket decimation for SVG paths so multi-year 3,000-point
 * curves never force the browser to tessellate thousands of sub-pixel vertices.
 */
function sampleVisibleIndices(
  timeH: readonly number[],
  values: readonly number[],
  range: [number, number],
): number[] {
  const [minH, maxH] = range
  const margin = (maxH - minH) * 0.08
  const lo = minH - margin
  const hi = maxH + margin

  let start = 0
  while (start < timeH.length && timeH[start]! < lo) start++
  let end = start
  while (end < timeH.length && timeH[end]! <= hi) end++
  if (end < timeH.length) end++ // include 1 anchor point past right edge

  const count = end - start
  if (count <= 0) return []

  const maxBuckets = Math.max(180, Math.min(420, Math.ceil(plotW.value * 0.85)))
  if (count <= maxBuckets * 2) {
    const out: number[] = new Array(count)
    for (let k = 0; k < count; k++) out[k] = start + k
    return out
  }

  const out: number[] = [start]
  const bucketSize = count / maxBuckets
  for (let b = 0; b < maxBuckets; b++) {
    const bStart = start + Math.floor(b * bucketSize)
    const bEnd = Math.min(end, start + Math.floor((b + 1) * bucketSize))
    if (bStart >= bEnd) continue
    let minIdx = bStart
    let maxIdx = bStart
    let minV = values[bStart]!
    let maxV = minV
    for (let i = bStart + 1; i < bEnd; i++) {
      const v = values[i]!
      if (v < minV) { minV = v; minIdx = i }
      if (v > maxV) { maxV = v; maxIdx = i }
    }
    if (minIdx <= maxIdx) {
      if (out[out.length - 1] !== minIdx) out.push(minIdx)
      if (maxIdx !== minIdx) out.push(maxIdx)
    } else {
      if (out[out.length - 1] !== maxIdx) out.push(maxIdx)
      out.push(minIdx)
    }
  }
  if (out[out.length - 1] !== end - 1) out.push(end - 1)
  return out
}

function buildLinePath(
  timeH: readonly number[],
  values: readonly number[],
  range = viewRange.value,
): string {
  const indices = sampleVisibleIndices(timeH, values, range)
  if (indices.length === 0) return ''
  let d = ''
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]!
    const x = mapX(timeH[i]!, range).toFixed(1)
    const y = mapY(values[i]!).toFixed(1)
    d += k === 0 ? `M${x},${y}` : `L${x},${y}`
  }
  return d
}

function buildAreaPath(
  timeH: readonly number[],
  values: readonly number[],
  range = viewRange.value,
): string {
  const indices = sampleVisibleIndices(timeH, values, range)
  if (indices.length === 0) return ''
  const baseY = (pad.value.top + plotH.value).toFixed(1)
  const firstX = mapX(timeH[indices[0]!]!, range).toFixed(1)
  let d = `M${firstX},${baseY}`
  let lastX = firstX
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]!
    const x = mapX(timeH[i]!, range).toFixed(1)
    const y = mapY(values[i]!).toFixed(1)
    d += `L${x},${y}`
    lastX = x
  }
  return `${d}L${lastX},${baseY}Z`
}

function buildBandPath(
  timeH: readonly number[],
  low: readonly number[],
  high: readonly number[],
  range = viewRange.value,
): string {
  const indices = sampleVisibleIndices(timeH, high, range)
  if (indices.length < 2) return ''

  let d = ''
  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k]!
    const x = mapX(timeH[idx]!, range).toFixed(1)
    const y = mapY(high[idx]!).toFixed(1)
    d += k === 0 ? `M${x},${y}` : `L${x},${y}`
  }
  for (let k = indices.length - 1; k >= 0; k--) {
    const idx = indices[k]!
    const x = mapX(timeH[idx]!, range).toFixed(1)
    const y = mapY(low[idx]!).toFixed(1)
    d += `L${x},${y}`
  }
  return `${d}Z`
}

// ─── Axes Ticks ───────────────────────────────────────────────────

const yTicks = computed(() => {
  const max = preparedData.value.yMax
  const count = 4
  const ticks: Array<{ val: number; y: number; label: string }> = []
  for (let i = 0; i <= count; i++) {
    const val = (max / count) * i
    const label =
      val === 0 ? '0' :
      val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` :
      val >= 10 ? String(Math.round(val)) :
      val >= 1 ? val.toFixed(1) : val.toFixed(2)
    ticks.push({ val, y: mapY(val, max), label })
  }
  return ticks
})

const xTicks = computed(() => {
  const [minH, maxH] = viewRange.value
  const spanH = Math.max(1, maxH - minH)
  const targetCount = isMobile.value ? 4 : Math.max(5, Math.floor(plotW.value / 115))
  const rawStep = spanH / targetCount
  const niceSteps = [1, 2, 3, 4, 6, 12, 24, 48, 72, 120, 168, 336, 720]
  const stepH = niceSteps.find(s => s >= rawStep) ?? Math.ceil(rawStep / 24) * 24

  // Align tick start to local timezone boundary
  const tzOffsetH = new Date().getTimezoneOffset() / 60
  const localMin = minH - tzOffsetH
  const firstLocal = Math.ceil(localMin / stepH) * stepH
  const firstH = firstLocal + tzOffsetH

  const ticks: Array<{ timeH: number; x: number; label: string; isMajor: boolean }> = []
  let prevDay = -1
  for (let tickH = firstH; tickH <= maxH + 1e-6; tickH += stepH) {
    const x = mapX(tickH)
    if (x < pad.value.left - 2 || x > pad.value.left + plotW.value + 2) continue
    const dt = new Date(tickH * 3_600_000)
    const dayKey = dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate()
    const isNewDay = dayKey !== prevDay
    prevDay = dayKey

    let label: string
    if (stepH < 24) {
      const hh = String(dt.getHours()).padStart(2, '0')
      const mm = String(dt.getMinutes()).padStart(2, '0')
      label = isNewDay ? `${dt.getMonth() + 1}/${dt.getDate()} ${hh}:${mm}` : `${hh}:${mm}`
    } else if (dt.getDate() === 1) {
      label = t.value.valenceChart.monthTick(dt.getMonth() + 1)
    } else {
      label = `${dt.getMonth() + 1}/${dt.getDate()}`
    }
    ticks.push({ timeH: tickH, x, label, isMajor: dt.getDate() === 1 })
  }
  return ticks
})

const nowX = computed(() => {
  const nowH = nowMs.value / 3_600_000
  const [minH, maxH] = viewRange.value
  if (nowH < minH || nowH > maxH) return null
  return mapX(nowH)
})

const visibleDoseTicks = computed(() => {
  const [minH, maxH] = viewRange.value
  const drugMap = new Map(allDrugs.value.map(dr => [dr.drug_id, dr]))
  const out: Array<{ id: string; x: number; label: string }> = []
  let lastX = -Infinity
  for (const d of doses.value) {
    if (d.time_h < minH || d.time_h > maxH) continue
    const drug = drugMap.get(d.drug_id)
    if (drug && (drug.tracked_only || drug.model_type === 'tracked_only')) continue
    const x = mapX(d.time_h)
    // Skip visually overlapping ticks (< 3px apart) so 1,600 doses never bloat SVG DOM
    if (x - lastX < 3) continue
    lastX = x
    const drugLabel = drug ? getDrugPrimaryName(drug, locale.value) : d.drugName
    out.push({
      id: d.dose_id,
      x,
      label: `${drugLabel} ${d.display_amount.toFixed(1)}${d.display_unit}`,
    })
    if (out.length >= 180) break
  }
  return out
})

// ─── Crosshair / Telemetry Readout ────────────────────────────────

const activeInspectTimeH = computed(() => hoverTimeH.value ?? nowMs.value / 3_600_000)

const telemetryItems = computed(() => {
  const inspectT = activeInspectTimeH.value
  return preparedData.value.series
    .filter(s => !s.hidden)
    .map(s => {
      const rawVal = interpolateConcentration(s.timeH, s.raw, inspectT) ?? 0
      const calVal = s.calibrated ? interpolateConcentration(s.timeH, s.calibrated, inspectT) : null
      const ci95Lo = s.ci95Low ? interpolateConcentration(s.timeH, s.ci95Low, inspectT) : null
      const ci95Hi = s.ci95High ? interpolateConcentration(s.timeH, s.ci95High, inspectT) : null
      const displayVal = calVal ?? rawVal
      const matched = allDrugs.value.find(
        d => d.name === s.name || (s.zhName && d.zh_name === s.zhName) || d.group_id === s.groupId,
      )
      return {
        key: s.key,
        name: matched
          ? getDrugPrimaryName(matched, locale.value)
          : getDrugPrimaryName({ name: s.name, zhName: s.zhName }, locale.value),
        color: s.color,
        unit: s.unit,
        rawVal,
        calVal,
        displayVal,
        ci95Lo,
        ci95Hi,
        y: mapY(displayVal),
      }
    })
})

const hoverX = computed(() => {
  if (hoverTimeH.value === null) return null
  const [minH, maxH] = viewRange.value
  if (hoverTimeH.value < minH || hoverTimeH.value > maxH) return null
  return mapX(hoverTimeH.value)
})

function fmtVal(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0'
  if (v >= 100) return v.toFixed(1)
  if (v >= 10) return v.toFixed(1)
  if (v >= 1) return v.toFixed(2)
  return v.toFixed(3)
}

// ─── Mini-Scrubber Geometry ───────────────────────────────────────

const scrubberPreviewPath = computed(() => {
  const first = preparedData.value.series.find(s => !s.hidden) ?? preparedData.value.series[0]
  if (!first || first.timeH.length < 2) return ''
  const [fMin, fMax] = fullExtent.value
  const span = Math.max(1e-6, fMax - fMin)
  const arr = first.calibrated ?? first.raw
  const peak = Math.max(arrayMax(arr), 1e-6)
  const w = Math.max(100, chartWidth.value - 24)
  const h = 16
  const stride = Math.max(1, Math.floor(first.timeH.length / 180))
  let d = ''
  for (let i = 0; i < first.timeH.length; i += stride) {
    const x = (((first.timeH[i]! - fMin) / span) * w).toFixed(1)
    const y = (h - (arr[i]! / peak) * (h - 4) - 2).toFixed(1)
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
    const span = sMax - sMin
    const shiftH = -(dx / plotW.value) * span
    customRange.value = [sMin + shiftH, sMax + shiftH]
    return
  }
  hoverTimeH.value = clientXToTimeH(e.clientX)
}

function onPlotPointerLeave() {
  if (!isPanning.value) {
    hoverTimeH.value = null
  }
}

function onPlotPointerDown(e: PointerEvent) {
  if (e.button !== 0 || !preparedData.value.series.length) return
  if (e.pointerType === 'touch') {
    // On touch: 1-finger scrubs crosshair cleanly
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
  if (!preparedData.value.series.length) return
  e.preventDefault()
  const anchorH = clientXToTimeH(e.clientX) ?? (viewRange.value[0] + viewRange.value[1]) / 2
  const [minH, maxH] = viewRange.value
  const span = maxH - minH
  const zoomFactor = e.deltaY > 0 ? 1.18 : 1 / 1.18
  const nextSpan = Math.max(6, Math.min(24 * 365, span * zoomFactor))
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
    const nextSpan = Math.max(6, Math.min(24 * 365, (sMax - sMin) * scale))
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

// ─── Scrubber Drag Handlers ───────────────────────────────────────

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
    const nextMin = Math.max(fMin, Math.min(sMax - 6, sMin + deltaH))
    customRange.value = [nextMin, sMax]
  } else if (scrubMode.value === 'right') {
    const nextMax = Math.min(fMax, Math.max(sMin + 6, sMax + deltaH))
    customRange.value = [sMin, nextMax]
  }
}

function stopScrub() {
  scrubMode.value = 'none'
  window.removeEventListener('pointermove', onScrubMove)
  window.removeEventListener('pointerup', stopScrub)
  window.removeEventListener('pointercancel', stopScrub)
}

// ─── Legend Toggle & Export ───────────────────────────────────────

function toggleSeries(key: string) {
  const next = new Set(hiddenSeries.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  hiddenSeries.value = next
}

function seriesDisplayName(s: { name: string; zhName?: string; groupId?: string }): string {
  const matched = allDrugs.value.find(
    d => d.name === s.name || (s.zhName && d.zh_name === s.zhName) || (s.groupId && d.group_id === s.groupId),
  )
  return matched
    ? getDrugPrimaryName(matched, locale.value)
    : getDrugPrimaryName({ name: s.name, zhName: s.zhName }, locale.value)
}

async function handleRefresh() {
  nowMs.value = Date.now()
  await sim.simulate(true)
  toast.success(t.value.valenceChart.refreshedToast)
}

function exportSeries(format: 'json' | 'csv' | 'txt') {
  exportMenuOpen.value = false
  const results = sim.rawResults.value
  const bands = sim.calibrationBands.value
  if (!results.length) {
    toast.error(t.value.valenceChart.noDataExportToast)
    return
  }
  const stamp = new Date().toISOString().slice(0, 10)
  let content = ''
  let mime = 'text/plain;charset=utf-8'

  if (format === 'json') {
    mime = 'application/json;charset=utf-8'
    content = JSON.stringify(
      results.map(r => ({
        drug_name: r.drug_name,
        display_unit: r.display_unit,
        time_h: r.time_h,
        concentrations: r.concentrations,
        calibration: bands.get(r.drug_name) ?? null,
      })),
      null,
      2,
    )
  } else if (format === 'csv') {
    mime = 'text/csv;charset=utf-8'
    const lines = ['drug,unit,iso_time,time_h,predicted,calibrated,ci68_low,ci68_high,ci95_low,ci95_high']
    for (const r of results) {
      const band = bands.get(r.drug_name)
      for (let i = 0; i < r.time_h.length; i++) {
        const th = r.time_h[i]!
        const iso = new Date(th * 3_600_000).toISOString()
        lines.push(
          `${r.drug_name},${r.display_unit},${iso},${th.toFixed(4)},${r.concentrations[i]!.toFixed(4)},` +
          `${band ? band.calibrated[i]!.toFixed(4) : ''},` +
          `${band ? band.ci68_low[i]!.toFixed(4) : ''},` +
          `${band ? band.ci68_high[i]!.toFixed(4) : ''},` +
          `${band ? band.ci95_low[i]!.toFixed(4) : ''},` +
          `${band ? band.ci95_high[i]!.toFixed(4) : ''}`,
        )
      }
    }
    content = lines.join('\n')
  } else {
    const lines = [t.value.valenceChart.txtHeader(new Date().toLocaleString()), '']
    for (const s of sim.summaries.value) {
      const calVal = s.calibratedCurrent !== null ? s.calibratedCurrent.toFixed(2) : null
      lines.push(
        t.value.valenceChart.txtLine(
          seriesDisplayName(s),
          s.current.toFixed(2),
          s.unit,
          s.peak.toFixed(2),
          formatCompactDateTime(s.peakTimeH * 3_600_000),
          calVal,
        ),
      )
    }
    content = lines.join('\n')
  }

  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `valence-curve-${stamp}.${format}`
  a.click()
  URL.revokeObjectURL(url)
  toast.success(t.value.valenceChart.exportedToast(format.toUpperCase()))
}

// ─── Resize & Lifecycle ───────────────────────────────────────────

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
  }, 60_000)
})

onBeforeUnmount(() => {
  stopScrub()
  resizeObserver?.disconnect()
  if (nowTimer !== null) clearInterval(nowTimer)
})
</script>

<template>
  <section class="vchart-root shape-rect" data-chart-interactive>
    <!-- Top Control Strip -->
    <div class="vchart-toolbar shape-rect">
      <div class="toolbar-left">
        <span v-if="eff.hasEffectDoses.value" class="kind-chip shape-pill">{{ t.valenceChart.pkChip }}</span>
        <VlSegmentedControl
          v-model="timeWindow"
          :options="windowOptions"
          size="md"
          surface="activity"
          :aria-label="t.valenceChart.timeRangeAria"
        />
      </div>

      <div class="toolbar-right">
        <button
          v-if="isZoomed && preparedData.series.length > 0"
          type="button"
          class="toolbar-pill shape-pill"
          :title="t.valenceChart.resetViewTitle"
          @click="resetZoom"
        >
          <VlIcon name="reset" :size="12" />
          <span>{{ t.valenceChart.resetView }}</span>
        </button>

        <button
          type="button"
          class="toolbar-icon-btn"
          :title="t.valenceChart.refreshTitle"
          @click="handleRefresh"
        >
          <VlIcon name="refresh" :size="14" />
        </button>

        <div class="export-wrap">
          <button
            type="button"
            class="toolbar-icon-btn"
            :class="{ active: exportMenuOpen }"
            :title="t.valenceChart.exportTitle"
            @click="exportMenuOpen = !exportMenuOpen"
          >
            <VlIcon name="download" :size="14" />
          </button>

          <div v-if="exportMenuOpen" class="export-popover shape-rect">
            <button type="button" class="export-item shape-rect" @click="exportSeries('csv')">{{ t.valenceChart.exportCsv }}</button>
            <button type="button" class="export-item shape-rect" @click="exportSeries('json')">{{ t.valenceChart.exportJson }}</button>
            <button type="button" class="export-item shape-rect" @click="exportSeries('txt')">{{ t.valenceChart.exportTxt }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Flat Geometric SVG Plot Stage -->
    <div
      ref="chartHostRef"
      class="vchart-stage shape-rect"
      :class="{ panning: isPanning, mobile: isMobile, empty: preparedData.series.length === 0 }"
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
        v-if="preparedData.series.length > 0"
        class="vchart-svg"
        :width="chartWidth"
        :height="chartHeight"
        :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
      >
        <defs>
          <clipPath id="valence-plot-clip">
            <rect :x="pad.left" :y="pad.top - 4" :width="plotW" :height="plotH + 8" />
          </clipPath>
        </defs>

        <!-- Y-Axis Unit Header -->
        <text
          v-if="preparedData.anchorUnit"
          :x="pad.left - 8"
          y="14"
          text-anchor="end"
          class="axis-unit-text"
        >
          {{ preparedData.anchorUnit }}
        </text>

        <!-- Horizontal Gridlines & Y Ticks -->
        <g class="grid-group">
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
        <g class="x-ticks-group">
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

        <!-- Clipped Curves, CI Bands, Area Fills, Lab Dots & Now Line -->
        <g clip-path="url(#valence-plot-clip)">
          <!-- Optional HRT Target Reference Bands -->
          <template v-if="hrtTargetOverlay">
            <g v-for="band in hrtTargetOverlay" :key="`hrt-band-${band.id}`">
              <rect
                :x="pad.left"
                :y="band.y"
                :width="plotW"
                :height="band.h"
                :fill="band.fill"
                fill-opacity="0.08"
              />
              <line
                :x1="pad.left"
                :x2="pad.left + plotW"
                :y1="band.yTop"
                :y2="band.yTop"
                :stroke="band.fill"
                stroke-opacity="0.45"
                stroke-width="1"
                stroke-dasharray="4 3"
              />
              <text
                :x="pad.left + plotW - 4"
                :y="band.yTop + 11"
                text-anchor="end"
                :fill="band.fill"
                fill-opacity="0.82"
                font-size="9.5"
                font-weight="700"
              >
                {{ band.label }}
              </text>
            </g>
          </template>

          <!-- Dose administration markers along baseline -->
          <line
            v-for="dt in visibleDoseTicks"
            :key="dt.id"
            :x1="dt.x"
            :x2="dt.x"
            :y1="pad.top + plotH - 6"
            :y2="pad.top + plotH"
            class="dose-tick-mark"
          >
            <title>{{ dt.label }}</title>
          </line>

          <!-- Series Layers -->
          <template v-for="s in preparedData.series" :key="s.key">
            <template v-if="!s.hidden">
              <!-- Subtle flat area tint under active curve -->
              <path
                :d="buildAreaPath(s.timeH, s.calibrated ?? s.raw)"
                :fill="s.color"
                fill-opacity="0.08"
              />

              <!-- 95% CI flat translucent polygon -->
              <path
                v-if="s.ci95Low && s.ci95High"
                :d="buildBandPath(s.timeH, s.ci95Low, s.ci95High)"
                :fill="s.color"
                fill-opacity="0.12"
              />

              <!-- 68% CI flat translucent polygon -->
              <path
                v-if="s.ci68Low && s.ci68High"
                :d="buildBandPath(s.timeH, s.ci68Low, s.ci68High)"
                :fill="s.color"
                fill-opacity="0.22"
              />

              <!-- Predicted PK Line -->
              <path
                :d="buildLinePath(s.timeH, s.raw)"
                fill="none"
                :stroke="s.color"
                :stroke-width="s.hasCalibration ? 1.5 : 2.35"
                :stroke-dasharray="s.hasCalibration ? '5 4' : undefined"
                :stroke-opacity="s.hasCalibration ? 0.58 : 1"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <!-- Calibrated Line -->
              <path
                v-if="s.calibrated"
                :d="buildLinePath(s.timeH, s.calibrated)"
                fill="none"
                :stroke="s.color"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <!-- Lab Blood-Draw Scatter Circles -->
              <circle
                v-for="lab in s.labs"
                :key="lab.id"
                :cx="mapX(lab.timeH)"
                :cy="mapY(lab.value)"
                r="4.5"
                fill="var(--bg-base)"
                :stroke="s.color"
                stroke-width="2.4"
              >
                <title>{{ t.valenceChart.measuredTooltip(seriesDisplayName(s), lab.rawText) }}</title>
              </circle>
            </template>
          </template>

          <!-- Vertical "Now" Marker Line -->
          <g v-if="nowX !== null">
            <line
              :x1="nowX"
              :x2="nowX"
              :y1="pad.top"
              :y2="pad.top + plotH"
              class="now-line"
            />
          </g>

          <!-- Interactive Crosshair Hairline + Active Nodes -->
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
              :key="`node-${item.key}`"
              :cx="hoverX"
              :cy="item.y"
              r="4.5"
              :fill="item.color"
              stroke="var(--bg-base)"
              stroke-width="2"
            />
          </g>
        </g>

        <!-- "现在" Pill Badge cleanly above top gridline -->
        <g v-if="nowX !== null" :transform="`translate(${Math.min(pad.left + plotW - 24, Math.max(pad.left + 24, nowX))}, ${pad.top - 10})`">
          <rect x="-18" y="-9" width="36" height="17" rx="8.5" class="now-pill-bg" />
          <text x="0" y="3" text-anchor="middle" class="now-pill-text">{{ t.valenceChart.nowLabel }}</text>
        </g>
      </svg>

      <!-- Transparent Floating Hover / Scrub Tooltip (only visible while pointer/finger is on chart) -->
      <div
        v-if="hoverX !== null && hoverTimeH !== null && telemetryItems.length > 0"
        class="hover-tooltip shape-rect"
        :style="tooltipStyle"
      >
        <div class="tooltip-time">{{ formatCompactDateTime(hoverTimeH * 3_600_000) }}</div>
        <div v-for="item in telemetryItems" :key="`tip-${item.key}`" class="tooltip-row">
          <span class="tooltip-dot shape-circle" :style="{ backgroundColor: item.color }" />
          <span class="tooltip-name">{{ item.name }}</span>
          <strong class="tooltip-val">{{ fmtVal(item.displayVal) }}</strong>
          <span class="tooltip-unit">{{ item.unit }}</span>
        </div>
      </div>

      <!-- Empty State -->
      <VlEmptyState
        v-else-if="!sim.loading.value"
        compact
        shape="clover-4"
        :morph-shapes="['clover-4', 'cookie-7', 'flower', 'puffy']"
        icon="curve"
        :title="sim.error.value || t.valenceChart.emptyTitle"
        :description="t.valenceChart.emptyDesc"
        :cta-label="t.valenceChart.emptyCta"
        cta-icon="plus"
        @action="openAddDoseTab()"
      />
    </div>

    <!-- Minimal Flat Geometric Overview Scrubber (replaces clunky ECharts slider!) -->
    <div
      v-if="preparedData.series.length > 0"
      ref="scrubberRef"
      class="vchart-scrubber shape-rect"
      :title="t.valenceChart.scrubberTitle"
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
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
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
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  transition: background-color 0.2s var(--ease-nonlinear), color 0.2s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .toolbar-pill:hover {
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
  }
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
  transition:
    border-radius 0.22s var(--ease-decel),
    background-color 0.14s var(--ease-decel),
    color 0.14s var(--ease-decel);
}

@media (hover: hover) and (pointer: fine) {
  .toolbar-icon-btn:hover {
    border-radius: 14px;
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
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
  transition: background-color 0.14s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .export-item:hover {
    background-color: var(--accent-primary-soft);
    color: var(--accent-primary-text);
  }
}

/* Telemetry Readout Strip */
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
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
}

.telemetry-dot {
  width: 6px;
  height: 6px;
  background-color: var(--accent-secondary);
  flex-shrink: 0;
}

.telemetry-time.scrubbing .telemetry-dot {
  background-color: var(--accent-primary-ink);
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
  min-width: 134px;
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

.item-num {
  display: inline-block;
  min-width: 46px;
  text-align: right;
  font-weight: 800;
  color: var(--text-primary);
}

.item-unit {
  min-width: 36px;
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
  white-space: nowrap;
}

.item-cal-tag {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 6px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  white-space: nowrap;
}

.item-ci {
  display: inline-block;
  min-width: 90px;
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  white-space: nowrap;
}

@media (max-width: 640px) {
  .telemetry-time {
    min-width: 86px;
    padding: 0 6px;
  }

  .telemetry-values {
    gap: 8px;
  }

  .telemetry-item {
    min-width: 122px;
    font-size: var(--ui-font-sm);
  }

  .item-num {
    min-width: 40px;
  }
}

/* Plot Stage */
.vchart-stage {
  position: relative;
  width: 100%;
  height: 240px;
  background-color: var(--bg-base);
  cursor: crosshair;
  touch-action: none;
  overflow: hidden;
}

.vchart-stage.mobile {
  height: 184px;
  touch-action: pan-y;
}

.vchart-stage.empty {
  height: auto;
  min-height: 184px;
}

.vchart-stage.panning {
  cursor: grabbing;
}

.hover-tooltip {
  position: absolute;
  z-index: 30;
  pointer-events: none;
  padding: 6px 9px;
  min-width: 132px;
  max-width: 220px;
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
  max-width: 88px;
}

.tooltip-val {
  margin-left: auto;
  font-weight: 800;
  color: var(--text-primary);
}

.tooltip-unit {
  color: var(--text-muted);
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

.dose-tick-mark {
  stroke: var(--accent-primary);
  stroke-width: 2;
  opacity: 0.75;
}

.now-line {
  stroke: var(--accent-secondary);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.now-pill-bg {
  fill: var(--accent-secondary);
}

.now-pill-text {
  font-size: 10px;
  font-weight: 800;
  fill: var(--accent-secondary-ink);
}

.crosshair-line {
  stroke: var(--text-secondary);
  stroke-width: 1;
  stroke-opacity: 0.65;
}

/* Empty State */
.vchart-empty {
  height: 100%;
  padding: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
}

.empty-mark {
  position: relative;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mark-outer {
  position: absolute;
  inset: 0;
  background-color: var(--accent-primary-soft);
}

.mark-core {
  position: relative;
  width: 18px;
  height: 18px;
  background-color: var(--accent-secondary);
}

.empty-title {
  font-size: var(--ui-font-lg);
  font-weight: 800;
  color: var(--text-primary);
}

.empty-desc {
  font-size: var(--ui-font-md);
  color: var(--text-muted);
  max-width: 300px;
  line-height: 1.6;
}

/* Minimal Flat Scrubber */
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
  background-color: var(--accent-primary-soft);
  opacity: 0.72;
  cursor: grab;
  border-top: 2px solid var(--accent-primary);
  border-bottom: 2px solid var(--accent-primary);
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
  background-color: var(--accent-primary);
  cursor: ew-resize;
}

.scrubber-handle.left {
  left: 0;
}

.scrubber-handle.right {
  right: 0;
}

/* Legend Strip */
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
  transition: opacity 0.2s var(--ease-standard), background-color 0.2s var(--ease-standard);
}

.legend-pill.muted {
  opacity: 0.38;
}

@media (hover: hover) and (pointer: fine) {
  .legend-pill:hover {
    background-color: var(--bg-hover);
  }
}

.legend-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
}

.legend-unit {
  color: var(--text-muted);
  font-weight: 600;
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
