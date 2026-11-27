import type { DoseRecord, DrugRecord, DurationPhase } from '../types'
import { createOneCompartment, oneCompartmentAmount } from '../pk/oneComp'

/**
 * Subjective pharmacodynamic effect timeline modeled after Oyama Journal (journal.mahiro.uk).
 * Represents human-perceptible subjective drug effects over time [0, 1] rather than plasma concentration.
 */

export type EffectPhase = 'upcoming' | 'onset' | 'comeup' | 'peak' | 'offset' | 'after' | 'over'

export const EFFECT_PHASE_LABELS: Record<EffectPhase, string> = {
  upcoming: '尚未开始',
  onset: '潜伏起效',
  comeup: '药效上升',
  peak: '药效峰值',
  offset: '平稳回落',
  after: '余效期',
  over: '已消退',
}

export interface EffectCourse {
  /** Delay from intake until first perceptible effects (hours) */
  firstEffectsH: number
  /** Time from intake to reach peak plateau (hours) */
  peakStartH: number
  /** Time from intake when peak plateau begins descending (hours) */
  peakEndH: number
  /** Time from intake when primary subjective effects end (hours) */
  overH: number
  /** Optional end of residual after-effects (hours) */
  afterEndH?: number
  /** Normalized intensity ceiling in [0.3043, 1.0], matching journal.mahiro.uk min(1.15, max(0.35, strength)) / 1.15 */
  ceiling: number
  /** True when backed by documented durationRows; false when derived from PK (ka, half_life) */
  hasExactDuration: boolean
}

export interface EffectDoseEvent {
  doseId: string
  drugId: string
  drugName: string
  zhName?: string
  route: string
  doseAmount: number
  displayUnit: string
  timeH: number
  course: EffectCourse
}

export interface EffectSeries {
  drugId: string
  name: string
  zhName?: string
  hasExactDuration: boolean
  doses: EffectDoseEvent[]
  /** Sampled grid for combined substance intensity envelope (0..1) */
  timeH: number[]
  /** Combined perceived intensity [0..1] across overlapping doses of this substance */
  intensity: number[]
}

/**
 * Check whether a drug explicitly carries the `journal` tag/category/group.
 */
export function hasJournalTag(
  drug: Pick<DrugRecord, 'tags' | 'category' | 'group_id'> | null | undefined,
): boolean {
  if (!drug) return false
  if (drug.tags?.some(t => t.trim().toLowerCase() === 'journal')) return true
  if (drug.category?.trim().toLowerCase() === 'journal') return true
  if (drug.group_id?.trim().toLowerCase() === 'journal') return true
  return false
}

/**
 * Determine whether a drug should be plotted on the Subjective Perceived Effect chart
 * (either from the Journal library or a Custom drug tagged `journal`).
 */
export function isEffectJournalDrug(
  drug: Pick<DrugRecord, 'source' | 'tags' | 'category' | 'group_id'> | null | undefined,
): boolean {
  if (!drug) return false
  if (drug.source === 'journal') return true
  return drug.source === 'custom' && hasJournalTag(drug)
}

function findMatchingPhase(drug: DrugRecord, route: string): DurationPhase | null {
  const map = drug.duration_phases
  if (!map) return null
  const rLow = (route || 'oral').toLowerCase()
  for (const [k, v] of Object.entries(map)) {
    if (k.toLowerCase() === rLow && v) return v
  }
  const first = Object.values(map)[0]
  return first ?? null
}

/**
 * Derive a realistic subjective phase course [firstEffects, peakStart, peakEnd, over]
 * directly from one-compartment (ka, half_life) when explicit duration_phases are absent.
 */
function synthesizeCourseFromPk(drug: DrugRecord, route: string): Omit<EffectCourse, 'ceiling' | 'hasExactDuration'> {
  const rLow = (route || 'oral').toLowerCase()
  const rp = drug.route_params?.[rLow]
  const merged = rp ? { ...drug.parameters, ...rp } : drug.parameters
  const model = createOneCompartment(merged)
  const isIv = rLow === 'intravenous' || merged.iv_bolus === 1

  const halfLife = merged.half_life && merged.half_life > 0 ? merged.half_life : Math.LN2 / model.ke
  const spanH = Math.min(24 * 7, Math.max(2, halfLife * 6))
  const samples = 240
  const dt = spanH / samples

  const vals = new Array<number>(samples + 1)
  let peak = 0
  let peakIdx = 0

  if (isIv) {
    peak = 1
    peakIdx = 0
    for (let i = 0; i <= samples; i++) {
      vals[i] = Math.exp(-model.ke * i * dt)
    }
  } else {
    for (let i = 0; i <= samples; i++) {
      const v = oneCompartmentAmount(i * dt, 1.0, model)
      vals[i] = v
      if (v > peak) {
        peak = v
        peakIdx = i
      }
    }
  }

  if (peak <= 0) {
    return {
      firstEffectsH: 0.25,
      peakStartH: 0.75,
      peakEndH: 2.0,
      overH: 5.0,
    }
  }

  let firstEffectsH = isIv ? 0.01 : 0.1
  let peakStartH = isIv ? 0.05 : Math.max(0.15, peakIdx * dt)
  let peakEndH = Math.max(peakStartH + 0.15, peakIdx * dt)
  let overH = Math.max(peakEndH + 0.25, halfLife * 2.5)

  for (let i = 1; i <= peakIdx; i++) {
    const frac = vals[i]! / peak
    if (frac >= 0.08) {
      firstEffectsH = i * dt
      break
    }
  }
  for (let i = 1; i <= peakIdx; i++) {
    const frac = vals[i]! / peak
    if (frac >= 0.82) {
      peakStartH = Math.max(firstEffectsH + 0.03, i * dt)
      break
    }
  }
  for (let i = peakIdx; i <= samples; i++) {
    const frac = vals[i]! / peak
    if (frac >= 0.82) {
      peakEndH = Math.max(peakStartH + 0.05, i * dt)
    }
    if (frac >= 0.12) {
      overH = Math.max(peakEndH + 0.1, i * dt)
    }
  }

  if (isIv) {
    firstEffectsH = 0.005
    peakStartH = 0.025
  }

  return {
    firstEffectsH,
    peakStartH: Math.max(firstEffectsH + 0.02, peakStartH),
    peakEndH: Math.max(peakStartH + 0.05, peakEndH),
    overH: Math.max(peakEndH + 0.1, overH),
  }
}

/**
 * Resolve exact `EffectCourse` (in hours from intake) and intensity ceiling U in [0.3043, 1.0]
 * for a logged Journal / `journal`-tagged dose.
 */
export function resolveEffectCourse(
  drug: DrugRecord,
  dose: DoseRecord,
  referenceDoseMg?: number,
): EffectCourse {
  const refMg =
    drug.parameters.common_dose_mg && drug.parameters.common_dose_mg > 0
      ? drug.parameters.common_dose_mg
      : referenceDoseMg

  const strength =
    refMg && refMg > 0 && dose.dose_amount > 0
      ? (drug.parameters.common_dose_mg ? dose.dose_amount / refMg : 0.78 * (dose.dose_amount / refMg))
      : 0.78

  const ceiling = Math.min(1.15, Math.max(0.35, strength)) / 1.15

  const phase = findMatchingPhase(drug, dose.route)
  if (phase) {
    const firstEffectsH = Math.max(0, phase.onset_h ?? 0)
    const fallbackTotal = phase.total_h && phase.total_h > 0 ? phase.total_h : 4.0
    const comeupH =
      phase.comeup_h !== undefined && phase.comeup_h > 0
        ? phase.comeup_h
        : Math.max(0.03, Math.min(0.45, (phase.peak_h ?? fallbackTotal * 0.35) * 0.25))
    const peakStartH = firstEffectsH + comeupH
    const peakH =
      phase.peak_h !== undefined && phase.peak_h > 0
        ? phase.peak_h
        : Math.max(0.2, (fallbackTotal - peakStartH) * 0.45)
    const peakEndH = peakStartH + peakH
    const offsetH =
      phase.offset_h !== undefined && phase.offset_h > 0
        ? phase.offset_h
        : Math.max(0.2, fallbackTotal > peakEndH ? fallbackTotal - peakEndH : peakH * 0.8)
    const overH = peakEndH + offsetH
    const afterEndH =
      phase.after_h !== undefined && phase.after_h > 0 ? overH + phase.after_h : undefined

    return {
      firstEffectsH,
      peakStartH,
      peakEndH,
      overH,
      ...(afterEndH !== undefined ? { afterEndH } : {}),
      ceiling,
      hasExactDuration: true,
    }
  }

  const synth = synthesizeCourseFromPk(drug, dose.route)
  return {
    ...synth,
    ceiling,
    hasExactDuration: false,
  }
}

/**
 * Invert 1D monotonic cubic Bezier X(u) = targetX and evaluate Y(u).
 * Because all journal.mahiro.uk control point X fractions satisfy 0 < cx1 < cx2 < 1,
 * X(u) is strictly monotone increasing on [0, 1].
 */
function sampleCubicBezierYAtX(
  targetX: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): number {
  const span = x3 - x0
  if (span <= 1e-9) return y3
  if (targetX <= x0) return y0
  if (targetX >= x3) return y3

  const evalX = (u: number) => {
    const inv = 1 - u
    return (
      inv * inv * inv * x0 +
      3 * inv * inv * u * x1 +
      3 * inv * u * u * x2 +
      u * u * u * x3
    )
  }
  const evalXDeriv = (u: number) => {
    const inv = 1 - u
    return (
      3 * inv * inv * (x1 - x0) +
      6 * inv * u * (x2 - x1) +
      3 * u * u * (x3 - x2)
    )
  }

  let lo = 0
  let hi = 1
  let u = (targetX - x0) / span
  for (let iter = 0; iter < 12; iter++) {
    const err = evalX(u) - targetX
    if (Math.abs(err) < 1e-6 * span) break
    if (err > 0) hi = u
    else lo = u
    const d = evalXDeriv(u)
    const next = Math.abs(d) > 1e-9 ? u - err / d : 0.5 * (lo + hi)
    u = next > lo && next < hi ? next : 0.5 * (lo + hi)
  }

  const inv = 1 - u
  return (
    inv * inv * inv * y0 +
    3 * inv * inv * u * y1 +
    3 * inv * u * u * y2 +
    u * u * u * y3
  )
}

/**
 * Evaluate journal.mahiro.uk's piecewise cubic Bezier subjective effect intensity [0..1]
 * at elapsed time `tauH = t - doseTimeH` hours.
 */
export function evalEffectCourseAt(tauH: number, course: EffectCourse): number {
  if (!Number.isFinite(tauH) || tauH < 0 || tauH > course.overH) return 0

  const { firstEffectsH: w, peakStartH: re, peakEndH: j, overH: end, ceiling: u } = course

  // 1. Latency ramp (0 -> 0.01)
  if (tauH <= w) {
    return w > 1e-6 ? 0.01 * (tauH / w) : 0.01
  }

  // 2. Smooth S-curve comeup (w -> peakStartH)
  if (tauH <= re) {
    return sampleCubicBezierYAtX(
      tauH,
      w, 0.01,
      w + (re - w) * 0.55, 0.04 * u,
      w + (re - w) * 0.60, u,
      re, u,
    )
  }

  // 3. Peak plateau
  if (tauH <= j) {
    return u
  }

  // 4. Smooth cubic offset come-down (peakEndH -> overH)
  return sampleCubicBezierYAtX(
    tauH,
    j, u,
    j + (end - j) * 0.45, u,
    j + (end - j) * 0.50, 0.02,
    end, 0,
  )
}

/**
 * Return exact Bezier segment control coordinates in `(timeH, intensity)` space
 * matching journal.mahiro.uk `N(E)` for direct crisp SVG cubic rendering.
 */
export interface EffectCurveSegments {
  t0: number
  tOnset: number
  tComeupC1: [number, number]
  tComeupC2: [number, number]
  tPeakStart: number
  tPeakEnd: number
  tOffsetC1: [number, number]
  tOffsetC2: [number, number]
  tOver: number
  ceiling: number
}

export function getEffectCurveSegments(doseTimeH: number, course: EffectCourse): EffectCurveSegments {
  const { firstEffectsH: w, peakStartH: re, peakEndH: j, overH: end, ceiling: u } = course
  return {
    t0: doseTimeH,
    tOnset: doseTimeH + w,
    tComeupC1: [doseTimeH + w + (re - w) * 0.55, 0.04 * u],
    tComeupC2: [doseTimeH + w + (re - w) * 0.60, u],
    tPeakStart: doseTimeH + re,
    tPeakEnd: doseTimeH + j,
    tOffsetC1: [doseTimeH + j + (end - j) * 0.45, u],
    tOffsetC2: [doseTimeH + j + (end - j) * 0.50, 0.02],
    tOver: doseTimeH + end,
    ceiling: u,
  }
}

/**
 * Determine human-readable subjective phase at elapsed `tauH` hours after a dose.
 */
export function getEffectPhase(tauH: number, course: EffectCourse): EffectPhase {
  if (tauH < 0) return 'upcoming'
  if (tauH < course.firstEffectsH) return 'onset'
  if (tauH < course.peakStartH) return 'comeup'
  if (tauH < course.peakEndH) return 'peak'
  if (tauH < course.overH) return 'offset'
  if (course.afterEndH !== undefined && tauH < course.afterEndH) return 'after'
  return 'over'
}

/**
 * Build grouped subjective effect series & sampled Bliss-independent envelopes across overlapping doses.
 */
export function simulateEffectSeries(
  doses: readonly DoseRecord[],
  resolveDrug: (drugId: string) => DrugRecord | undefined,
): EffectSeries[] {
  const buckets = new Map<string, { drug: DrugRecord; doses: DoseRecord[] }>()

  for (const dose of doses) {
    if (dose.route.toLowerCase() === 'patchremove') continue
    const drug = resolveDrug(dose.drug_id)
    if (!drug || !isEffectJournalDrug(drug)) continue
    let bucket = buckets.get(drug.drug_id)
    if (!bucket) {
      bucket = { drug, doses: [] }
      buckets.set(drug.drug_id, bucket)
    }
    bucket.doses.push(dose)
  }

  const series: EffectSeries[] = []

  for (const { drug, doses: drugDoses } of buckets.values()) {
    const sorted = [...drugDoses].sort((a, b) => a.timestamp - b.timestamp)
    const positiveAmts = sorted.map(d => d.dose_amount).filter(v => v > 0).sort((a, b) => a - b)
    const medianMg = positiveAmts.length > 0 ? positiveAmts[Math.floor(positiveAmts.length / 2)]! : undefined

    const events: EffectDoseEvent[] = []
    let minT = Infinity
    let maxT = -Infinity
    let anyExact = false

    for (const d of sorted) {
      const course = resolveEffectCourse(drug, d, medianMg)
      if (course.hasExactDuration) anyExact = true
      const endT = d.timestamp + course.overH
      if (d.timestamp < minT) minT = d.timestamp
      if (endT > maxT) maxT = endT
      const unit =
        d.input_unit ||
        drug.routes.find(r => r.route.toLowerCase() === (d.route || 'oral').toLowerCase())?.unit ||
        drug.dose_unit ||
        'mg'
      events.push({
        doseId: d.dose_id,
        drugId: drug.drug_id,
        drugName: drug.name,
        zhName: drug.zh_name,
        route: d.route || 'oral',
        doseAmount: d.dose_amount,
        displayUnit: unit,
        timeH: d.timestamp,
        course,
      })
    }

    const startTime = minT - 0.5
    const endTime = maxT + 1.0
    const span = Math.max(1.0, endTime - startTime)
    const steps = Math.min(1800, Math.max(240, Math.ceil(span / 0.05)))
    const stepSize = span / (steps - 1)
    const invStep = 1 / stepSize

    const survival = new Float64Array(steps).fill(1.0)
    for (const ev of events) {
      const iStart = Math.max(0, Math.floor((ev.timeH - startTime) * invStep))
      const iEnd = Math.min(steps - 1, Math.ceil((ev.timeH + ev.course.overH - startTime) * invStep))
      for (let i = iStart; i <= iEnd; i++) {
        const tau = startTime + i * stepSize - ev.timeH
        if (tau >= 0 && tau <= ev.course.overH) {
          const y = evalEffectCourseAt(tau, ev.course)
          if (y > 0) {
            survival[i]! *= 1 - Math.min(1, y)
          }
        }
      }
    }

    const timeH = new Array<number>(steps)
    const intensity = new Array<number>(steps)
    for (let i = 0; i < steps; i++) {
      timeH[i] = startTime + i * stepSize
      intensity[i] = Math.min(1, Math.max(0, 1 - survival[i]!))
    }

    series.push({
      drugId: drug.drug_id,
      name: drug.name,
      zhName: drug.zh_name,
      hasExactDuration: anyExact,
      doses: events,
      timeH,
      intensity,
    })
  }

  return series.sort((a, b) => a.name.localeCompare(b.name))
}
