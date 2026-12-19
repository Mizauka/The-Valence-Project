<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  VlBadge,
  VlButton,
  VlQuadrantCanvas,
  VlSegmentedControl,
  VlSlider,
  VlSwitch,
  ZERO_QUADRANT_METRICS,
  type SegmentOption,
  type VlQuadrantMetrics,
  type VlQuadrantPoint,
  type VlQuadrantStroke,
} from '@mizauka/valance-ui-vue'
import { useSiteCopy } from '@/i18n'

type PreviewTab = 'pk' | 'tolerance' | 'feelings'
type TolWindow = '7d' | '30d' | '60d'

const { copy } = useSiteCopy()

const activeTab = ref<PreviewTab>('pk')
const doseFactor = ref(1.0)
const calibrationOn = ref(true)
const hoverRatio = ref<number | null>(null)
const tolWindow = ref<TolWindow>('30d')

// Feelings quadrant live state
const qPoints = ref<VlQuadrantPoint[]>([{ x: 0.34, y: -0.22 }])
const qStrokes = ref<VlQuadrantStroke[]>([])
const qMetrics = ref<VlQuadrantMetrics>({
  valence: 0.34,
  arousal: -0.22,
  spread: 0.14,
  sampleCount: 1,
  isEmpty: false,
  intensity: 0.4,
  zone: 'lowPositive',
})

const tabOptions = computed<SegmentOption<PreviewTab>[]>(() => [
  { value: 'pk', label: copy.value.preview.tabs.pk, icon: 'curve' },
  { value: 'tolerance', label: copy.value.preview.tabs.tolerance, icon: 'biotech' },
  { value: 'feelings', label: copy.value.preview.tabs.feelings, icon: 'sparkles' },
])

const tolWindowOptions = computed<SegmentOption<TolWindow>[]>(() => [
  { value: '7d', label: copy.value.preview.tolerance.window7 },
  { value: '30d', label: copy.value.preview.tolerance.window30 },
  { value: '60d', label: copy.value.preview.tolerance.window60 },
])

// ─── Analytical Synthetic PK Model (Demo Only) ───────────────────────
const W = 520
const H = 220
const PAD = { l: 38, r: 16, t: 18, b: 26 }
const plotW = W - PAD.l - PAD.r
const plotH = H - PAD.t - PAD.b

function evalBateman(t: number, ka: number, ke: number, scale: number): number {
  if (t <= 0) return 0
  return scale * (ka / (ka - ke)) * (Math.exp(-ke * t) - Math.exp(-ka * t))
}

function evalDepot(t: number, scale: number): number {
  let sum = 0
  for (const doseTime of [-96, -24, 24]) {
    const dt = t - doseTime
    if (dt > 0) {
      sum += evalBateman(dt, 0.095, 0.014, scale * 1.15)
    }
  }
  return sum
}

function evalOral(t: number, scale: number): number {
  let sum = 0
  for (const doseTime of [-24, 0, 24, 48]) {
    const dt = t - doseTime
    if (dt > 0) {
      sum += evalBateman(dt, 0.58, 0.072, scale * 0.62)
    }
  }
  return sum
}

const pkSamples = computed(() => {
  const N = 84
  const calMult = calibrationOn.value ? 1.12 : 1.0
  const scale = doseFactor.value
  const pts: Array<{
    t: number
    x: number
    a: number
    b: number
    aHi: number
    aLo: number
    aHi95: number
    aLo95: number
  }> = []
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const t = -24 + u * 96 // -24h to +72h
    const rawA = evalDepot(t, scale) * calMult
    const rawB = evalOral(t, scale)
    const distFromLab = Math.abs(t - 10) / 72
    const relErr = calibrationOn.value ? 0.08 + 0.14 * distFromLab : 0.24
    pts.push({
      t,
      x: PAD.l + u * plotW,
      a: rawA,
      b: rawB,
      aHi: rawA * (1 + relErr),
      aLo: Math.max(0, rawA * (1 - relErr)),
      aHi95: rawA * (1 + relErr * 1.85),
      aLo95: Math.max(0, rawA * (1 - relErr * 1.85)),
    })
  }
  return pts
})

const pkMaxY = computed(() => {
  const peak = Math.max(
    1.2,
    ...pkSamples.value.map((p) => (calibrationOn.value ? p.aHi95 : p.a) * 1.1),
  )
  return peak
})

function yOf(val: number): number {
  const clamped = Math.max(0, Math.min(val / pkMaxY.value, 1))
  return PAD.t + plotH * (1 - clamped)
}

function buildLinePath(getter: (p: (typeof pkSamples.value)[number]) => number): string {
  return pkSamples.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${yOf(getter(p)).toFixed(1)}`)
    .join(' ')
}

function buildBandPath(
  topGetter: (p: (typeof pkSamples.value)[number]) => number,
  botGetter: (p: (typeof pkSamples.value)[number]) => number,
): string {
  const pts = pkSamples.value
  const top = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${yOf(topGetter(p)).toFixed(1)}`).join(' ')
  const bot = [...pts]
    .reverse()
    .map((p) => `L${p.x.toFixed(1)},${yOf(botGetter(p)).toFixed(1)}`)
    .join(' ')
  return `${top} ${bot} Z`
}

const pathA = computed(() => buildLinePath((p) => p.a))
const pathB = computed(() => buildLinePath((p) => p.b))
const band68 = computed(() => buildBandPath((p) => p.aHi, (p) => p.aLo))
const band95 = computed(() => buildBandPath((p) => p.aHi95, (p) => p.aLo95))

const nowX = PAD.l + (24 / 96) * plotW
const labT = 10
const labX = PAD.l + ((labT + 24) / 96) * plotW
const labVal = computed(() => evalDepot(labT, doseFactor.value) * 1.12)
const labY = computed(() => yOf(labVal.value))

const activeSample = computed(() => {
  const pts = pkSamples.value
  if (hoverRatio.value === null) {
    return pts[Math.round((24 / 96) * (pts.length - 1))]!
  }
  const idx = Math.max(0, Math.min(pts.length - 1, Math.round(hoverRatio.value * (pts.length - 1))))
  return pts[idx]!
})

const pkPeakDisplay = computed(() => {
  const maxVal = Math.max(...pkSamples.value.map((p) => p.a))
  return `${(maxVal * 100).toFixed(0)} rel.`
})

const pkTroughDisplay = computed(() => {
  const minVal = Math.min(...pkSamples.value.map((p) => p.a))
  return `${(minVal * 100).toFixed(0)} rel.`
})

function onSvgPointerMove(e: PointerEvent) {
  const el = e.currentTarget as SVGSVGElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const relX = ((e.clientX - rect.left) / rect.width) * W
  const u = (relX - PAD.l) / plotW
  hoverRatio.value = Math.max(0, Math.min(1, u))
}

function onSvgPointerLeave() {
  hoverRatio.value = null
}

// ─── Receptor Tolerance ODE Preview (Synthetic) ──────────────────────
const tolSamples = computed(() => {
  const days = tolWindow.value === '7d' ? 7 : tolWindow.value === '60d' ? 60 : 30
  const N = 72
  const pts: Array<{ x: number; yA: number; yB: number }> = []
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const day = u * days
    const peakDay = days * 0.42
    const valA =
      day < peakDay
        ? 0.64 * (1 - Math.exp(-day / (days * 0.14)))
        : 0.64 * (1 - Math.exp(-peakDay / (days * 0.14))) * Math.exp(-(day - peakDay) / (days * 0.34))
    const shiftB = Math.max(0, day - days * 0.18)
    const peakB = days * 0.24
    const valB =
      shiftB <= 0
        ? 0
        : shiftB < peakB
          ? 0.44 * (1 - Math.exp(-shiftB / (days * 0.08)))
          : 0.44 * (1 - Math.exp(-peakB / (days * 0.08))) * Math.exp(-(shiftB - peakB) / (days * 0.22))
    pts.push({
      x: PAD.l + u * plotW,
      yA: PAD.t + plotH * (1 - valA),
      yB: PAD.t + plotH * (1 - valB),
    })
  }
  return pts
})

const tolPathA = computed(() =>
  tolSamples.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yA.toFixed(1)}`).join(' '),
)
const tolAreaA = computed(() => {
  const pts = tolSamples.value
  const base = (PAD.t + plotH).toFixed(1)
  return `${tolPathA.value} L${pts[pts.length - 1]!.x.toFixed(1)},${base} L${pts[0]!.x.toFixed(1)},${base} Z`
})
const tolPathB = computed(() =>
  tolSamples.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yB.toFixed(1)}`).join(' '),
)
const tolAreaB = computed(() => {
  const pts = tolSamples.value
  const base = (PAD.t + plotH).toFixed(1)
  return `${tolPathB.value} L${pts[pts.length - 1]!.x.toFixed(1)},${base} L${pts[0]!.x.toFixed(1)},${base} Z`
})
const tolNowX = PAD.l + 0.68 * plotW

// ─── Feelings Quadrant Handlers ──────────────────────────────────────
function onPointAdded(pt: VlQuadrantPoint) {
  qPoints.value = [...qPoints.value.slice(-15), pt]
}

function onStrokeAdded(stroke: VlQuadrantStroke) {
  qStrokes.value = [...qStrokes.value.slice(-5), stroke]
}

function onMetricsChange(metrics: VlQuadrantMetrics) {
  qMetrics.value = metrics
}

function clearQuadrant() {
  qPoints.value = []
  qStrokes.value = []
  qMetrics.value = ZERO_QUADRANT_METRICS
}

const quadrantLabels = computed(() => ({
  topLeft: copy.value.preview.feelings.topLeft,
  topRight: copy.value.preview.feelings.topRight,
  bottomLeft: copy.value.preview.feelings.bottomLeft,
  bottomRight: copy.value.preview.feelings.bottomRight,
}))
</script>

<template>
  <div class="preview-shell">
    <div class="preview-topbar">
      <div class="preview-brand">
        <span class="preview-dot" />
        <span class="preview-title">VALENCE WORKBENCH</span>
      </div>
      <VlBadge tone="neutral">{{ copy.preview.demoTag }}</VlBadge>
    </div>

    <div class="preview-tabs-row">
      <VlSegmentedControl v-model="activeTab" :options="tabOptions" size="sm" full-width />
    </div>

    <!-- Tab 1: Interactive Synthetic PK Curve -->
    <div v-if="activeTab === 'pk'" class="preview-body">
      <div class="preview-telemetry">
        <div class="telemetry-item">
          <span class="series-swatch" style="background: var(--accent-primary)" />
          <span class="telemetry-name">{{ copy.preview.pk.seriesA }}</span>
          <strong class="telemetry-val">{{ (activeSample.a * 100).toFixed(0) }}</strong>
        </div>
        <div class="telemetry-item">
          <span class="series-swatch" style="background: var(--accent-secondary)" />
          <span class="telemetry-name">{{ copy.preview.pk.seriesB }}</span>
          <strong class="telemetry-val">{{ (activeSample.b * 100).toFixed(0) }}</strong>
        </div>
        <div class="telemetry-time">
          {{ activeSample.t >= 0 ? `+${Math.round(activeSample.t)}h` : `${Math.round(activeSample.t)}h` }}
        </div>
      </div>

      <div class="preview-chart-frame">
        <svg
          :viewBox="`0 0 ${W} ${H}`"
          class="preview-svg"
          role="img"
          aria-label="Synthetic pharmacokinetic simulation preview"
          @pointermove="onSvgPointerMove"
          @pointerleave="onSvgPointerLeave"
        >
          <!-- Horizontal gridlines -->
          <g class="svg-grid">
            <line
              v-for="tick in [0, 0.25, 0.5, 0.75, 1]"
              :key="tick"
              :x1="PAD.l"
              :x2="W - PAD.r"
              :y1="PAD.t + plotH * (1 - tick)"
              :y2="PAD.t + plotH * (1 - tick)"
            />
            <text
              v-for="tick in [0, 0.5, 1]"
              :key="`lbl-${tick}`"
              :x="PAD.l - 6"
              :y="PAD.t + plotH * (1 - tick) + 3"
              text-anchor="end"
              class="svg-axis-label"
            >
              {{ Math.round(tick * 100) }}%
            </text>
          </g>

          <!-- X axis labels -->
          <g>
            <text
              v-for="h in [-24, 0, 24, 48, 72]"
              :key="h"
              :x="PAD.l + ((h + 24) / 96) * plotW"
              :y="H - 7"
              text-anchor="middle"
              class="svg-axis-label"
            >
              {{ h === 0 ? copy.preview.pk.now : h > 0 ? `+${h}h` : `${h}h` }}
            </text>
          </g>

          <!-- Confidence bands -->
          <path v-if="calibrationOn" :d="band95" class="svg-band-95" />
          <path v-if="calibrationOn" :d="band68" class="svg-band-68" />

          <!-- Curves -->
          <path :d="pathB" class="svg-line-secondary" />
          <path :d="pathA" class="svg-line-primary" />

          <!-- Now vertical line -->
          <line :x1="nowX" :x2="nowX" :y1="PAD.t" :y2="PAD.t + plotH" class="svg-now-line" />

          <!-- Lab anchor marker -->
          <g v-if="calibrationOn">
            <line :x1="labX" :x2="labX" :y1="PAD.t" :y2="PAD.t + plotH" class="svg-lab-line" />
            <circle :cx="labX" :cy="labY" r="5" class="svg-lab-dot" />
            <text :x="labX + 8" :y="Math.max(PAD.t + 12, labY - 4)" class="svg-lab-label">
              {{ copy.preview.pk.labAnchor }}
            </text>
          </g>

          <!-- Hover crosshair -->
          <g v-if="hoverRatio !== null">
            <line :x1="activeSample.x" :x2="activeSample.x" :y1="PAD.t" :y2="PAD.t + plotH" class="svg-hover-line" />
            <circle :cx="activeSample.x" :cy="yOf(activeSample.a)" r="4" class="svg-dot-primary" />
            <circle :cx="activeSample.x" :cy="yOf(activeSample.b)" r="4" class="svg-dot-secondary" />
          </g>
        </svg>
      </div>

      <div class="preview-controls">
        <div class="control-block">
          <VlSlider
            v-model="doseFactor"
            :min="0.5"
            :max="2.0"
            :step="0.05"
            :label="copy.preview.pk.doseLabel"
            unit="×"
            show-value
          />
        </div>
        <div class="control-switch-row">
          <span class="control-switch-label">{{ copy.preview.pk.calToggle }}</span>
          <VlSwitch v-model="calibrationOn" />
        </div>
      </div>

      <div class="preview-stats-strip">
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.pk.peakLabel }}</span>
          <strong class="mini-stat-val">{{ pkPeakDisplay }}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.pk.troughLabel }}</span>
          <strong class="mini-stat-val">{{ pkTroughDisplay }}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.pk.ciLabel }}</span>
          <strong class="mini-stat-val">{{ calibrationOn ? copy.preview.pk.ciOn : copy.preview.pk.ciOff }}</strong>
        </div>
      </div>
    </div>

    <!-- Tab 2: Receptor Tolerance ODE -->
    <div v-else-if="activeTab === 'tolerance'" class="preview-body">
      <div class="tol-header">
        <span class="tol-formula">{{ copy.preview.tolerance.caption }}</span>
        <div class="tol-window-switch">
          <VlSegmentedControl v-model="tolWindow" :options="tolWindowOptions" size="sm" />
        </div>
      </div>

      <div class="preview-chart-frame">
        <svg :viewBox="`0 0 ${W} ${H}`" class="preview-svg" role="img" aria-label="Receptor tolerance ODE preview">
          <g class="svg-grid">
            <line
              v-for="tick in [0, 0.25, 0.5, 0.75, 1]"
              :key="tick"
              :x1="PAD.l"
              :x2="W - PAD.r"
              :y1="PAD.t + plotH * (1 - tick)"
              :y2="PAD.t + plotH * (1 - tick)"
            />
            <text
              v-for="tick in [0, 0.5, 1]"
              :key="`t-${tick}`"
              :x="PAD.l - 6"
              :y="PAD.t + plotH * (1 - tick) + 3"
              text-anchor="end"
              class="svg-axis-label"
            >
              {{ Math.round(tick * 100) }}%
            </text>
          </g>

          <path :d="tolAreaA" class="svg-area-primary" />
          <path :d="tolAreaB" class="svg-area-secondary" />
          <path :d="tolPathA" class="svg-line-primary" />
          <path :d="tolPathB" class="svg-line-secondary" />

          <line :x1="tolNowX" :x2="tolNowX" :y1="PAD.t" :y2="PAD.t + plotH" class="svg-now-line" />
          <rect :x="tolNowX - 18" :y="PAD.t - 2" width="36" height="16" fill="var(--accent-primary)" />
          <text :x="tolNowX" :y="PAD.t + 10" text-anchor="middle" class="svg-now-pill-text">
            {{ copy.preview.tolerance.now }}
          </text>
        </svg>
      </div>

      <div class="tol-legend-row">
        <span class="telemetry-item">
          <span class="series-swatch" style="background: var(--accent-primary)" />
          <span>{{ copy.preview.tolerance.seriesA }}</span>
        </span>
        <span class="telemetry-item">
          <span class="series-swatch" style="background: var(--accent-secondary)" />
          <span>{{ copy.preview.tolerance.seriesB }}</span>
        </span>
      </div>

      <p class="preview-footnote">{{ copy.preview.tolerance.recoveryHint }}</p>
    </div>

    <!-- Tab 3: Live Interactive Feelings 4-Quadrant -->
    <div v-else class="preview-body">
      <div class="quad-header">
        <span class="quad-caption">{{ copy.preview.feelings.caption }}</span>
        <VlButton size="sm" variant="outline" shape="pill" @click="clearQuadrant">
          {{ copy.preview.feelings.reset }}
        </VlButton>
      </div>

      <div class="quad-canvas-wrap">
        <VlQuadrantCanvas
          :points="qPoints"
          :strokes="qStrokes"
          :labels="quadrantLabels"
          :height="240"
          :border-radius="0"
          interactive
          show-border
          @point-added="onPointAdded"
          @stroke-added="onStrokeAdded"
          @metrics-change="onMetricsChange"
        />
      </div>

      <div class="preview-stats-strip">
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.feelings.valence }}</span>
          <strong class="mini-stat-val">
            {{ !qMetrics.isEmpty ? (qMetrics.valence >= 0 ? `+${qMetrics.valence.toFixed(2)}` : qMetrics.valence.toFixed(2)) : '—' }}
          </strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.feelings.arousal }}</span>
          <strong class="mini-stat-val">
            {{ !qMetrics.isEmpty ? (qMetrics.arousal >= 0 ? `+${qMetrics.arousal.toFixed(2)}` : qMetrics.arousal.toFixed(2)) : '—' }}
          </strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">{{ copy.preview.feelings.spread }}</span>
          <strong class="mini-stat-val">{{ Math.round(qMetrics.spread * 100) }}%</strong>
        </div>
      </div>

      <p class="preview-footnote">{{ copy.preview.feelings.hint }}</p>
    </div>
  </div>
</template>
