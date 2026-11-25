import type { CalibrationBand, CalibrationModelType, LabResult } from './types'
import { convertConcentration } from './units'

// ─── Linear Interpolation ─────────────────────────────────────────

export function interpolateConcentration(
  timeH: readonly number[],
  conc: readonly number[],
  target: number,
): number | null {
  const n = timeH.length
  if (n === 0 || conc.length !== n) return null
  if (target <= timeH[0]!) return conc[0]!
  if (target >= timeH[n - 1]!) return conc[n - 1]!

  let low = 0
  let high = n - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    const tm = timeH[mid]!
    if (Math.abs(tm - target) < 1e-9) return conc[mid]!
    if (tm < target) low = mid
    else high = mid
  }

  const t0 = timeH[low]!
  const t1 = timeH[high]!
  if (Math.abs(t1 - t0) < 1e-12) return conc[low]!
  const frac = (target - t0) / (t1 - t0)
  return conc[low]! + (conc[high]! - conc[low]!) * frac
}

// ─── Ratio Interpolator ───────────────────────────────────────────

const MIN_SIM_CONC = 1e-6
const MIN_RATIO = 0.1
const MAX_RATIO = 10.0

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

export function buildRatioInterpolator(
  simTimeH: readonly number[],
  simConc: readonly number[],
  labs: readonly LabResult[],
  simUnit: string,
  molecularWeight: number,
): Array<[number, number]> {
  if (simTimeH.length === 0 || labs.length === 0) return []

  const points: Array<[number, number]> = []
  for (const lab of labs) {
    const obs = convertConcentration(lab.conc_value, lab.unit, simUnit, molecularWeight)
    if (!Number.isFinite(obs) || obs <= 0) continue
    const pred = interpolateConcentration(simTimeH, simConc, lab.time_h)
    if (pred === null || pred < MIN_SIM_CONC) continue
    const ratio = clamp(obs / pred, MIN_RATIO, MAX_RATIO)
    points.push([lab.time_h, ratio])
  }

  points.sort((a, b) => a[0] - b[0])
  return points
}

export function evalRatioInterpolator(
  points: ReadonlyArray<[number, number]>,
  timeH: number,
): number {
  const len = points.length
  if (len === 0) return 1.0
  if (len === 1) return points[0]![1]
  if (timeH <= points[0]![0]) return points[0]![1]
  if (timeH >= points[len - 1]![0]) return points[len - 1]![1]

  let low = 0
  let high = len - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (Math.abs(points[mid]![0] - timeH) < 1e-9) return points[mid]![1]
    if (points[mid]![0] < timeH) low = mid
    else high = mid
  }

  const left = points[low]!
  const right = points[high]!
  const dt = right[0] - left[0]
  if (Math.abs(dt) < 1e-12) return left[1]
  const frac = (timeH - left[0]) / dt
  return clamp(left[1] + (right[1] - left[1]) * frac, MIN_RATIO, MAX_RATIO)
}

// ─── Ornstein-Uhlenbeck Kalman Filter + RTS Backward Smoother ────

export interface OUKalmanParams {
  /** Observation noise std in log-space (~20% assay CV) */
  tau: number
  /** Mean-reversion rate (h^-1), default half-life = 7 days */
  theta: number
  /** Process diffusion volatility (h^-0.5) */
  sigma: number
  /** Long-run prior log-ratio mean (0 => ratio = 1) */
  mu: number
}

export const DEFAULT_OU_KALMAN_PARAMS: OUKalmanParams = {
  tau: 0.198,
  theta: Math.LN2 / (7 * 24),
  sigma: 0.02,
  mu: 0.0,
}

export interface OUKalmanResult {
  m: Float64Array
  p: Float64Array
  usedObsCount: number
}

export function buildOUKalman(
  simTimeH: readonly number[],
  simConc: readonly number[],
  labs: readonly LabResult[],
  simUnit: string,
  molecularWeight: number,
  params: OUKalmanParams = DEFAULT_OU_KALMAN_PARAMS,
): OUKalmanResult {
  const n = simTimeH.length
  if (n === 0) {
    return { m: new Float64Array(0), p: new Float64Array(0), usedObsCount: 0 }
  }

  const tau2 = params.tau * params.tau
  const pInf = (params.sigma * params.sigma) / (2 * params.theta)
  const tMin = simTimeH[0]!
  const tMax = simTimeH[n - 1]!

  // Collect valid log-ratio observations within simulation time span
  const labObs: Array<[number, number]> = []
  for (const lab of labs) {
    if (lab.time_h < tMin || lab.time_h > tMax) continue
    const obs = convertConcentration(lab.conc_value, lab.unit, simUnit, molecularWeight)
    if (!Number.isFinite(obs) || obs <= 0) continue
    const pred = interpolateConcentration(simTimeH, simConc, lab.time_h)
    if (pred === null || pred < MIN_SIM_CONC) continue
    const z = Math.log(obs) - Math.log(pred)
    if (!Number.isFinite(z) || Math.abs(z) > 3.5) continue
    labObs.push([lab.time_h, z])
  }
  labObs.sort((a, b) => a[0] - b[0])

  if (labObs.length === 0) {
    const outM = new Float64Array(n).fill(params.mu)
    const outP = new Float64Array(n).fill(pInf)
    return { m: outM, p: outP, usedObsCount: 0 }
  }

  // Merge sorted simTimeH and labObs timestamps in O(N + M)
  const grid: number[] = []
  const simToGridIdx = new Int32Array(n)
  let si = 0
  let li = 0
  while (si < n || li < labObs.length) {
    const ts = si < n ? simTimeH[si]! : Infinity
    const tl = li < labObs.length ? labObs[li]![0] : Infinity
    if (ts <= tl) {
      if (grid.length === 0 || Math.abs(grid[grid.length - 1]! - ts) > 1e-12) {
        grid.push(ts)
      }
      simToGridIdx[si] = grid.length - 1
      si++
    } else {
      if (grid.length === 0 || Math.abs(grid[grid.length - 1]! - tl) > 1e-12) {
        grid.push(tl)
      }
      li++
    }
  }

  const gridN = grid.length
  const mFwd = new Float64Array(gridN)
  const pFwd = new Float64Array(gridN)
  const mPred = new Float64Array(gridN)
  const pPred = new Float64Array(gridN)

  let m = params.mu
  let p = pInf
  let labPtr = 0

  // Forward Kalman filter
  for (let i = 0; i < gridN; i++) {
    if (i > 0) {
      const dt = grid[i]! - grid[i - 1]!
      if (dt > 0) {
        const phi = Math.exp(-params.theta * dt)
        const q = pInf * (1 - phi * phi)
        m = params.mu + phi * (m - params.mu)
        p = phi * phi * p + q
      }
    }

    mPred[i] = m
    pPred[i] = p

    while (labPtr < labObs.length && Math.abs(labObs[labPtr]![0] - grid[i]!) < 1e-9) {
      const s = p + tau2
      const k = p / s
      m += k * (labObs[labPtr]![1] - m)
      p = (1 - k) * p
      labPtr++
    }

    mFwd[i] = m
    pFwd[i] = Math.max(p, 1e-12)
  }

  // Rauch-Tung-Striebel (RTS) backward smoother
  const mSmooth = new Float64Array(mFwd)
  const pSmooth = new Float64Array(pFwd)

  for (let i = gridN - 2; i >= 0; i--) {
    const dt = grid[i + 1]! - grid[i]!
    if (dt <= 0) continue
    const phi = Math.exp(-params.theta * dt)
    const predVar = pPred[i + 1]!
    const gain = predVar > 1e-12 ? (pFwd[i]! * phi) / predVar : 0
    mSmooth[i] = mFwd[i]! + gain * (mSmooth[i + 1]! - mPred[i + 1]!)
    pSmooth[i] = Math.max(1e-9, pFwd[i]! + gain * gain * (pSmooth[i + 1]! - predVar))
  }

  const outM = new Float64Array(n)
  const outP = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const gIdx = simToGridIdx[i]!
    outM[i] = mSmooth[gIdx]!
    outP[i] = pSmooth[gIdx]!
  }

  return { m: outM, p: outP, usedObsCount: labObs.length }
}

// ─── Calibration Band Generation ──────────────────────────────────

export function generateCalibrationBand(
  model: CalibrationModelType,
  simTimeH: readonly number[],
  simConc: readonly number[],
  labs: readonly LabResult[],
  simUnit: string,
  molecularWeight: number,
): CalibrationBand | null {
  const n = simTimeH.length
  if (n === 0 || labs.length === 0) return null

  if (model === 'ou-kalman') {
    const res = buildOUKalman(simTimeH, simConc, labs, simUnit, molecularWeight)
    if (res.usedObsCount === 0) return null

    const calibrated = new Array<number>(n)
    const ci95_low = new Array<number>(n)
    const ci95_high = new Array<number>(n)
    const ci68_low = new Array<number>(n)
    const ci68_high = new Array<number>(n)

    for (let i = 0; i < n; i++) {
      const c0 = simConc[i]!
      if (c0 <= 0) {
        calibrated[i] = 0
        ci95_low[i] = 0
        ci95_high[i] = 0
        ci68_low[i] = 0
        ci68_high[i] = 0
        continue
      }
      const m = res.m[i]!
      const p = res.p[i]!
      const std = Math.sqrt(Math.max(0, p))

      // Log-normal posterior mean: E[exp(X)] = exp(m + p/2)
      calibrated[i] = c0 * Math.exp(m + 0.5 * p)
      ci95_low[i] = c0 * Math.exp(m - 1.96 * std)
      ci95_high[i] = c0 * Math.exp(m + 1.96 * std)
      ci68_low[i] = c0 * Math.exp(m - std)
      ci68_high[i] = c0 * Math.exp(m + std)
    }

    return { calibrated, ci95_low, ci95_high, ci68_low, ci68_high }
  }

  // Ratio interpolator (point estimate only; CI bounds match point estimate)
  const points = buildRatioInterpolator(simTimeH, simConc, labs, simUnit, molecularWeight)
  if (points.length === 0) return null

  const calibrated = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const c0 = simConc[i]!
    calibrated[i] = c0 > 0 ? Math.max(0, c0 * evalRatioInterpolator(points, simTimeH[i]!)) : 0
  }

  return {
    calibrated,
    ci95_low: [...calibrated],
    ci95_high: [...calibrated],
    ci68_low: [...calibrated],
    ci68_high: [...calibrated],
  }
}
