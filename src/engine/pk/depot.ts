import type { DoseExtras, DoseRecord } from '../types'
import { oneCompartmentAmount } from './oneComp'
import {
  stable2StepAmount,
  stable3StepAmount,
} from './math'

/**
 * Three-compartment linear cascade for ester depot prodrugs:
 *   Depot (A1) --k1--> Ester in circulation (A2) --k2--> Active drug (A3) --k3--> Eliminated
 *
 * Inverse Laplace of D * F * k1 * k2 / ((s + k1)(s + k2)(s + k3)),
 * using hrt.mahiro.uk's numerically stable sinh(o)/o and 20-term Taylor limits.
 */
export function analytic3CompartmentCascade(
  tau: number,
  doseMg: number,
  f: number,
  k1: number,
  k2: number,
  k3: number,
): number {
  return stable3StepAmount(tau, doseMg, f, k1, k2, k3)
}

/**
 * Biphasic depot injection (IM or SC) model: fast + slow release depot fractions.
 * Supports k1 scaling (e.g. SubQ = 0.5x IM depot release rate) and weight-scaled k3.
 */
export function depotInjectionAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
  k3Override?: number,
  k1Scale = 1.0,
): number {
  const fracFast = Math.min(1, Math.max(0, parameters.frac_fast ?? 0.5))
  const k1Fast = (parameters.k1_fast ?? 0.1) * k1Scale
  const k1Slow = (parameters.k1_slow ?? 0.01) * k1Scale
  const k2 = parameters.hydrolysis_k2 ?? 0
  const formationFrac = parameters.formation_frac ?? 1.0
  const k3 = k3Override ?? parameters.depot_clearance ?? parameters.k_clear ?? 0.041

  const f = formationFrac * molarFactor
  const doseFast = doseMg * fracFast
  const doseSlow = doseMg * (1 - fracFast)

  return (
    stable3StepAmount(tau, doseFast, f, k1Fast, k2, k3) +
    stable3StepAmount(tau, doseSlow, f, k1Slow, k2, k3)
  )
}

/**
 * Oral administration of an ester prodrug or E1-sulfate pool E2 tablet.
 * Uses 3-step E1 sulfate cascade when `oral_k2 > 0`, otherwise 2-step Bateman.
 */
export function depotOralAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
  k3Override?: number,
): number {
  const ka = parameters.oral_ka ?? parameters.ka ?? 0.32
  const k2 = parameters.oral_k2 ?? 0
  const k3 = k3Override ?? parameters.oral_ke ?? parameters.k_clear ?? 0.41
  const oralBio = parameters.oral_bioavailability ?? parameters.bioavailability ?? 0.03
  const f = oralBio * molarFactor
  if (k2 > 0) {
    return stable3StepAmount(tau, doseMg, f, ka, k2, k3)
  }
  return stable2StepAmount(tau, doseMg, f, ka, k3)
}

// ─── Sublingual Dual-Pathway Model (Mucosal + Swallowed) ──────────

const SUBLINGUAL_ANCHORS = [
  { key: 'quick', hold: 2, theta: 0.01 },
  { key: 'casual', hold: 5, theta: 0.04 },
  { key: 'standard', hold: 10, theta: 0.11 },
  { key: 'strict', hold: 15, theta: 0.18 },
] as const

const SUBLINGUAL_K_ABS = 1.8

function sublingualDissolveIntegral(holdMin: number): number {
  const kWash = Math.LN2 / (5 / 60) // ~5-minute tablet dissolution time
  const r = SUBLINGUAL_K_ABS + SUBLINGUAL_K_ABS
  const tH = holdMin / 60
  return (
    ((SUBLINGUAL_K_ABS * kWash) / (kWash - r)) *
    ((1 - Math.exp(-r * tH)) / r - (1 - Math.exp(-kWash * tH)) / kWash)
  )
}

/**
 * Convert hold duration in minutes into sublingual mucosal absorbed fraction theta,
 * matching hrt.mahiro.uk's piecewise anchor + saturation extension `t2()`.
 */
export function sublingualHoldToTheta(holdMin: number): number {
  if (!(holdMin > 0)) return 0
  const h = Math.max(1, holdMin)
  const last = SUBLINGUAL_ANCHORS[SUBLINGUAL_ANCHORS.length - 1]!
  if (h >= last.hold) {
    const scaled = last.theta * (sublingualDissolveIntegral(h) / sublingualDissolveIntegral(last.hold))
    return Math.min(1, Math.max(0, scaled))
  }
  for (let i = 0; i < SUBLINGUAL_ANCHORS.length - 1; i++) {
    const a = SUBLINGUAL_ANCHORS[i]!
    const b = SUBLINGUAL_ANCHORS[i + 1]!
    if (h >= a.hold && h <= b.hold) {
      const frac = (h - a.hold) / (b.hold - a.hold || 1)
      return Math.min(1, Math.max(0, a.theta + (b.theta - a.theta) * frac))
    }
  }
  const first = SUBLINGUAL_ANCHORS[0]!
  const second = SUBLINGUAL_ANCHORS[1]!
  const slope = (second.theta - first.theta) / (second.hold - first.hold || 1)
  return Math.min(1, Math.max(0, first.theta + (h - first.hold) * slope))
}

export function resolveSublingualTheta(extras?: DoseExtras, parameters?: Record<string, number>): number {
  if (extras?.sublingual_theta !== undefined && Number.isFinite(extras.sublingual_theta)) {
    return Math.min(1, Math.max(0, extras.sublingual_theta))
  }
  if (extras?.sublingual_hold_min !== undefined && Number.isFinite(extras.sublingual_hold_min)) {
    return sublingualHoldToTheta(extras.sublingual_hold_min)
  }
  if (extras?.sublingual_tier) {
    const paramKey = `sl_theta_${extras.sublingual_tier}`
    if (parameters && parameters[paramKey] !== undefined) {
      return Math.min(1, Math.max(0, parameters[paramKey]!))
    }
    const found = SUBLINGUAL_ANCHORS.find(a => a.key === extras.sublingual_tier)
    if (found) return found.theta
  }
  return parameters?.sl_theta_standard ?? 0.11
}

/**
 * Dual-pathway sublingual absorption matching hrt.mahiro.uk (`r2` / `e2`):
 *   - Mucosal branch (fraction theta): ka = 1.8 h^-1, optional k2 ester hydrolysis, rapid SL k3
 *   - Swallowed branch (fraction 1 - theta): oral absorption + oral F + optional E1 sulfate pool
 */
export function sublingualDualAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
  extras: DoseExtras | undefined,
  k3: number,
): number {
  if (tau < 0 || doseMg <= 0) return 0

  const theta = resolveSublingualTheta(extras, parameters)
  const k1Fast = parameters.sl_ka ?? SUBLINGUAL_K_ABS
  const k2Mucosal = parameters.hydrolysis_k2 ?? 0
  const kClearBase = parameters.k_clear ?? 0.41
  const kElimSL = parameters.sl_k_elim ?? 1.2
  const k3Fast = k2Mucosal === 0 ? k3 * (kElimSL / Math.max(1e-6, kClearBase)) : k3

  const k1Slow = parameters.oral_ka ?? 0.32
  const k2Slow = parameters.oral_k2 ?? 0
  const oralBio = parameters.oral_bioavailability ?? 0.03

  const doseMucosal = doseMg * theta
  const doseSwallowed = doseMg * (1 - theta)

  const mucosal =
    theta > 0
      ? stable3StepAmount(tau, doseMucosal, molarFactor, k1Fast, k2Mucosal, k3Fast)
      : 0
  const swallowed =
    1 - theta > 0
      ? stable3StepAmount(tau, doseSwallowed, oralBio * molarFactor, k1Slow, k2Slow, k3)
      : 0

  return mucosal + swallowed
}

// ─── Gel Site Selection ───────────────────────────────────────────

export function gelSiteBioavailability(
  parameters: Record<string, number>,
  extras?: DoseExtras,
): number {
  const site = extras?.gel_site ?? 'arm'
  if (site === 'scrotal' && parameters.gel_scrotal !== undefined) return parameters.gel_scrotal
  if (site === 'thigh' && parameters.gel_thigh !== undefined) return parameters.gel_thigh
  if (site === 'arm' && parameters.gel_arm !== undefined) return parameters.gel_arm
  return parameters.bioavailability ?? parameters.gel_arm ?? 0.05
}

// ─── Patch Apply / Remove FIFO Pairing & Zero/First-Order Release ──

const PATCH_MIN_GAP_H = 1
const PATCH_GRACE_H = 24
const PATCH_FALLBACK_MAX_H = 240

/**
 * Pair `patchApply` events with subsequent `patchRemove` events in the same hormone group,
 * following hrt.mahiro.uk's FIFO active-patch queue logic (`Gy` / `Ky`).
 * Returns a map from `dose_id` -> actual wear duration in hours (`wearH`).
 */
export function pairPatchRemovals(
  doses: DoseRecord[],
  getGroupKey: (dose: DoseRecord) => string,
): Map<string, number> {
  const wearHoursMap = new Map<string, number>()

  const getWearOverride = (d: DoseRecord): number | null => {
    const w = d.extras?.patch_wear_h
    return typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : null
  }

  const applies = doses
    .filter(d => d.route.toLowerCase() === 'patchapply')
    .sort((a, b) => {
      return (
        a.timestamp - b.timestamp ||
        (getWearOverride(a) ?? Infinity) - (getWearOverride(b) ?? Infinity) ||
        a.dose_amount - b.dose_amount ||
        (a.extras?.release_rate_ug_day ?? 0) - (b.extras?.release_rate_ug_day ?? 0) ||
        a.drug_id.localeCompare(b.drug_id) ||
        a.dose_id.localeCompare(b.dose_id)
      )
    })

  const removes = doses
    .filter(d => d.route.toLowerCase() === 'patchremove')
    .sort((a, b) => a.timestamp - b.timestamp)

  const pairedApplyIds = new Set<string>()
  let activeQueue: DoseRecord[] = []
  let nextIdx = 0

  for (const rem of removes) {
    const remGroup = getGroupKey(rem)
    while (nextIdx < applies.length && applies[nextIdx]!.timestamp <= rem.timestamp - PATCH_MIN_GAP_H) {
      activeQueue.push(applies[nextIdx++]!)
    }

    activeQueue = activeQueue.filter(app => {
      const wear = getWearOverride(app)
      return wear === null || app.timestamp + wear + PATCH_GRACE_H >= rem.timestamp
    })

    const matchIdx = activeQueue.findIndex(app => !remGroup || getGroupKey(app) === remGroup)
    if (matchIdx >= 0) {
      const app = activeQueue[matchIdx]!
      const wearH = rem.timestamp - app.timestamp
      if (wearH > 0) wearHoursMap.set(app.dose_id, wearH)
      pairedApplyIds.add(app.dose_id)
      activeQueue.splice(matchIdx, 1)
      continue
    }

    // Fallback: look backwards in sorted applies for nearest unpaired same-group patch
    let k = nextIdx - 1
    while (k >= 0 && remGroup && getGroupKey(applies[k]!) !== remGroup) k--
    if (k < 0) continue

    let start = k
    while (start > 0 && applies[start - 1]!.timestamp === applies[k]!.timestamp) start--
    for (let idx = start; idx <= k; idx++) {
      const app = applies[idx]!
      if (remGroup && getGroupKey(app) !== remGroup) continue
      if (pairedApplyIds.has(app.dose_id)) continue
      const maxHorizon = (getWearOverride(app) ?? 0) + PATCH_FALLBACK_MAX_H
      if (rem.timestamp <= app.timestamp + maxHorizon && rem.timestamp > app.timestamp) {
        wearHoursMap.set(app.dose_id, rem.timestamp - app.timestamp)
        pairedApplyIds.add(app.dose_id)
        break
      }
    }
  }

  return wearHoursMap
}

/**
 * Evaluate transdermal patch (`patchApply`) or sustained subcutaneous pellet amount in central compartment.
 * Matches hrt.mahiro.uk (`Bp` / `M2` / `R2` / `z2`):
 *   - Zero-order release (`rateMGh > 0`) up to `wearH`, then pure first-order k3 elimination
 *   - First-order release (`k1`) up to `wearH`, then pure first-order k3 elimination
 */
export function patchOrPelletAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
  wearH: number,
  releaseRateUGPerDay: number,
  k3: number,
): number {
  if (tau < 0) return 0
  const safeWear = wearH > 0 ? wearH : Number.MAX_VALUE
  const f = (parameters.bioavailability ?? 1.0) * molarFactor

  let rateMgH = 0
  if (releaseRateUGPerDay > 0) {
    rateMgH = (releaseRateUGPerDay / 24_000) * f
  } else if (parameters.default_rate_mg_h && parameters.default_rate_mg_h > 0) {
    rateMgH = parameters.default_rate_mg_h * f
  }

  if (rateMgH > 0) {
    const safeK3 = Math.max(1e-6, k3)
    if (tau <= safeWear) {
      return (rateMgH / safeK3) * (1 - Math.exp(-safeK3 * tau))
    }
    return (
      (rateMgH / safeK3) *
      (1 - Math.exp(-safeK3 * safeWear)) *
      Math.exp(-safeK3 * (tau - safeWear))
    )
  }

  if (doseMg <= 0) return 0
  const k1 = parameters.patch_k1 ?? parameters.ka ?? 0.0075
  if (tau <= safeWear) {
    return oneCompartmentAmount(tau, doseMg, { ka: k1, ke: k3, f })
  }
  const atRemoval = oneCompartmentAmount(safeWear, doseMg, { ka: k1, ke: k3, f })
  return atRemoval * Math.exp(-k3 * (tau - safeWear))
}
