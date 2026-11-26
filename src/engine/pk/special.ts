import type { DoseRecord } from '../types'
import { stable2StepAmount } from './math'

/**
 * Bi-exponential Bateman depot/disposition model used by Cyproterone Acetate (CPA):
 *   A(tau) = Er(tau, D, F * w_fast, ka, alpha) + Er(tau, D, F * w_slow, ka, beta)
 * Matching hrt.mahiro.uk's C2 / ql parameterization.
 */
export function biExponentialAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
): number {
  if (tau < 0 || doseMg <= 0) return 0
  const f = (parameters.bioavailability ?? 0.88) * molarFactor
  const ka = parameters.ka ?? 0.5
  const alpha = parameters.alpha ?? 0.25
  const beta =
    parameters.beta ??
    (parameters.half_life && parameters.half_life > 0
      ? Math.LN2 / parameters.half_life
      : Math.LN2 / 43.9)
  const wFast = parameters.w_fast ?? 5.2786
  const wSlow =
    parameters.w_slow ??
    (14 / (0.0035 * 60) - wFast / alpha) * beta

  const fast = wFast > 0 ? stable2StepAmount(tau, doseMg, f * wFast, ka, alpha) : 0
  const slow = wSlow > 0 ? stable2StepAmount(tau, doseMg, f * wSlow, ka, beta) : 0
  const total = fast + slow
  return total > 0 ? total : 0
}

/**
 * Instantaneous intravenous bolus first-order elimination:
 *   A(tau) = D * F * exp(-ke * tau)
 */
export function ivBolusAmount(
  tau: number,
  doseMg: number,
  ke: number,
  f = 1.0,
): number {
  if (tau < 0 || doseMg <= 0 || f <= 0) return 0
  const safeKe = Math.max(0, ke)
  const val = doseMg * f * Math.exp(-safeKe * tau)
  return val > 0 ? val : 0
}

/**
 * Saturable Michaelis-Menten + first-order GI absorption Widmark Blood Alcohol Concentration (BAC) model.
 * Integrates across all ethanol doses so staggered drinks accumulate and saturate hepatic ADH
 * clearance (~15 mg/dL/h = 0.015 % BAC/h), matching clinical ethanol kinetics and journal.mahiro.uk.
 *
 * Output is returned in `mg/dL` (100 mg/dL == 1.0 g/L == 0.1 % BAC).
 */
export function simulateWidmarkAlcohol(
  timeH: number[],
  doses: DoseRecord[],
  weightKg: number,
  parameters: Record<string, number>,
): number[] {
  const n = timeH.length
  if (n === 0) return []

  const safeWeight = Math.max(1, weightKg || 60)
  const widmarkR = parameters.widmark_r && parameters.widmark_r > 0 ? parameters.widmark_r : 0.615
  // Widmark distribution volume in deciliters (1 L = 10 dL) -> doseMg / vdDl gives mg/dL directly!
  const vdDl = widmarkR * safeWeight * 10.0
  const ka = parameters.ka && parameters.ka > 0 ? parameters.ka : 2.5
  const vmax =
    parameters.widmark_vmax_mg_dl_h && parameters.widmark_vmax_mg_dl_h > 0
      ? parameters.widmark_vmax_mg_dl_h
      : 15.0
  const km =
    parameters.widmark_km_mg_dl && parameters.widmark_km_mg_dl > 0
      ? parameters.widmark_km_mg_dl
      : 5.0
  const f = parameters.bioavailability && parameters.bioavailability > 0 ? parameters.bioavailability : 1.0

  const sortedDoses = [...doses]
    .filter(d => d.dose_amount > 0)
    .sort((a, b) => a.timestamp - b.timestamp)

  const out = new Array<number>(n).fill(0)
  if (sortedDoses.length === 0) return out

  const startTime = timeH[0]!
  const endTime = timeH[n - 1]!
  const simStart = Math.min(startTime, sortedDoses[0]!.timestamp)

  // Track GI gut amount (expressed in equivalent plasma mg/dL = mg_gut * F / vdDl) and central conc (mg/dL)
  let gutConcEq = 0
  let centralConc = 0
  let doseIdx = 0

  // Consume any doses strictly at or before simStart
  while (doseIdx < sortedDoses.length && sortedDoses[doseIdx]!.timestamp <= simStart) {
    gutConcEq += (sortedDoses[doseIdx]!.dose_amount * f) / vdDl
    doseIdx++
  }

  const maxSubStepH = 0.04 // 2.4 minutes for tight RK2 accuracy
  const integrateSegment = (tFrom: number, tTo: number) => {
    let t = tFrom
    while (t < tTo - 1e-12) {
      // Split at next dose timestamp if it falls before tTo
      const nextDose = doseIdx < sortedDoses.length ? sortedDoses[doseIdx]! : null
      const segTarget = nextDose && nextDose.timestamp <= tTo ? nextDose.timestamp : tTo

      while (t < segTarget - 1e-12) {
        const dt = Math.min(maxSubStepH, segTarget - t)
        // Midpoint / RK2 step for smooth absorption + saturable Michaelis-Menten clearance
        const dGut1 = -ka * gutConcEq
        const elim1 = centralConc > 0 ? (vmax * centralConc) / (km + centralConc) : 0
        const dCent1 = ka * gutConcEq - elim1

        const gutMid = Math.max(0, gutConcEq + 0.5 * dt * dGut1)
        const centMid = Math.max(0, centralConc + 0.5 * dt * dCent1)

        const dGut2 = -ka * gutMid
        const elim2 = centMid > 0 ? (vmax * centMid) / (km + centMid) : 0
        const dCent2 = ka * gutMid - elim2

        gutConcEq = Math.max(0, gutConcEq + dt * dGut2)
        centralConc = Math.max(0, centralConc + dt * dCent2)
        t += dt
      }

      if (nextDose && Math.abs(t - nextDose.timestamp) <= 1e-9) {
        while (doseIdx < sortedDoses.length && Math.abs(sortedDoses[doseIdx]!.timestamp - t) <= 1e-9) {
          gutConcEq += (sortedDoses[doseIdx]!.dose_amount * f) / vdDl
          doseIdx++
        }
      }
    }
  }

  let curT = simStart
  for (let i = 0; i < n; i++) {
    const targetT = timeH[i]!
    if (targetT > curT) {
      integrateSegment(curT, targetT)
      curT = targetT
    }
    out[i] = targetT < sortedDoses[0]!.timestamp ? 0 : centralConc
  }

  void endTime
  return out
}
