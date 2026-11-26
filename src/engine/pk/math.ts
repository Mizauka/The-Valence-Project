/**
 * Numerically stable pharmacokinetic cascade & allometric scaling primitives,
 * matching hrt.mahiro.uk's analytical solver.
 */

/**
 * Allometric clearance-to-volume elimination rate scaling factor:
 *   CL(W) = CL(70) * (W / 70)^0.75
 *   V(W)  = V(70)  * (W / 70)^1.00
 *   ke(W) / ke(70) = (W / 70)^(-0.25)
 */
export function allometricClearanceFactor(weightKg: number, refWeightKg = 70): number {
  const safeWeight = Math.max(1, Number.isFinite(weightKg) && weightKg > 0 ? weightKg : refWeightKg)
  return Math.pow(safeWeight / refWeightKg, -0.25)
}

/**
 * Numerically stable kernel for (exp(-k1*tau) - exp(-k3*tau)) / (k1 - k3)
 * Avoids catastrophic cancellation as |k3 - k1| * tau -> 0 using sinh(o)/o.
 */
export function stableBatemanKernel(k1: number, k3: number, tau: number): number {
  const halfDiffTau = (Math.abs(k3 - k1) * tau) / 2
  if (halfDiffTau > 1) {
    return (Math.exp(-k1 * tau) - Math.exp(-k3 * tau)) / (k1 - k3)
  }
  const sincH = halfDiffTau === 0 ? 1 : Math.sinh(halfDiffTau) / halfDiffTau
  return -tau * Math.exp(-((k1 + k3) / 2) * tau) * sincH
}

/**
 * Two-step linear cascade: A1 --k1--> A2 --k3--> out
 * Equivalent to D * F * k1 / (k3 - k1) * (exp(-k1*tau) - exp(-k3*tau))
 * with continuous confluent limit when k1 == k3.
 */
export function stable2StepAmount(
  tau: number,
  doseMg: number,
  f: number,
  k1: number,
  k3: number,
): number {
  if (tau < 0 || doseMg <= 0 || f <= 0 || k1 <= 0) return 0
  const val = -doseMg * f * k1 * stableBatemanKernel(k1, k3, tau)
  return val > 0 ? val : 0
}

/**
 * Numerically stable divided-difference kernel for 3-compartment cascade
 * 1 / ((s + k1)(s + k2)(s + k3)), switching to a 20-term symmetric Taylor series
 * around the mean rate when (maxRate - minRate) * tau < 0.5.
 */
export function stable3StepKernel(k1: number, k2: number, k3: number, tau: number): number {
  let a = k1
  let b = k2
  let c = k3
  if (a > b) [a, b] = [b, a]
  if (b > c) [b, c] = [c, b]
  if (a > b) [a, b] = [b, a]

  if ((c - a) * tau >= 0.5) {
    return (stableBatemanKernel(b, c, tau) - stableBatemanKernel(a, b, tau)) / (c - a)
  }

  const mean = (a + b + c) / 3
  const da = (mean - a) * tau
  const db = (mean - b) * tau
  const dc = (mean - c) * tau

  let m = 1
  let f = 1
  let g = 1
  let fact = 2
  let sum = 0.5
  for (let k = 1; k < 20; k++) {
    m *= da
    f = m + db * f
    g = f + dc * g
    fact *= k + 2
    sum += g / fact
  }
  return tau * tau * Math.exp(-mean * tau) * sum
}

/**
 * Three-step linear cascade: A1 --k1--> A2 --k2--> A3 --k3--> out
 * Falls back to 2-step Bateman when k2 <= 0.
 */
export function stable3StepAmount(
  tau: number,
  doseMg: number,
  f: number,
  k1: number,
  k2: number,
  k3: number,
): number {
  if (tau < 0 || doseMg <= 0 || f <= 0 || k1 <= 0) return 0
  if (k2 <= 0) {
    return stable2StepAmount(tau, doseMg, f, k1, k3)
  }
  const val = doseMg * f * k1 * k2 * stable3StepKernel(k1, k2, k3, tau)
  return val > 0 ? val : 0
}

/**
 * Solve Bateman absorption rate `ka` (h^-1) from elimination rate `ke` and target `tmaxH`:
 *   ln(ka / ke) / (ka - ke) = tmaxH
 */
export function solveKaFromTmax(ke: number, tmaxH: number): number {
  if (!Number.isFinite(ke) || ke <= 0) return 0.5
  if (!Number.isFinite(tmaxH) || tmaxH <= 0) return 50

  // Note: lim_{ka -> ke} ln(ka/ke)/(ka - ke) = 1/ke.
  // For ka > ke, tmax < 1/ke; for ka < ke (flip-flop), tmax > 1/ke.
  const confluentTmax = 1 / ke
  if (Math.abs(tmaxH - confluentTmax) < 1e-4) {
    return ke
  }

  if (tmaxH < confluentTmax) {
    let lo = ke + 1e-12
    let hi = Math.max(ke * 2, 50)
    // Expand hi if tmaxH is extremely fast
    while (Math.log(hi / ke) / (hi - ke) > tmaxH && hi < 500) {
      hi *= 2
    }
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi)
      const val = Math.log(mid / ke) / (mid - ke)
      if (val > tmaxH) lo = mid
      else hi = mid
    }
    return 0.5 * (lo + hi)
  }

  // Flip-flop regime (tmaxH > 1 / ke): ka < ke
  let lo = 1e-4
  let hi = ke - 1e-12
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi)
    const val = Math.log(mid / ke) / (mid - ke)
    if (val > tmaxH) lo = mid
    else hi = mid
  }
  return 0.5 * (lo + hi)
}
