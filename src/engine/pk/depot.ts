import { oneCompartmentAmount } from './oneComp'

/**
 * Three-compartment linear cascade for ester depot prodrugs:
 *   Depot (A1) --k1--> Ester in circulation (A2) --k2--> Active drug (A3) --k3--> Eliminated
 *
 * Inverse Laplace of D * F * k1 * k2 / ((s + k1)(s + k2)(s + k3)),
 * including exact analytical L'Hopital limits for all confluent rate cases.
 */
export function analytic3CompartmentCascade(
  tau: number,
  doseMg: number,
  f: number,
  k1: number,
  k2: number,
  k3: number,
): number {
  if (tau < 0 || doseMg <= 0 || f <= 0 || k1 <= 0) return 0

  // If hydrolysis rate k2 is not specified (<= 0), reduce to 2-step Bateman (k1 -> k3)
  if (k2 <= 0) {
    return oneCompartmentAmount(tau, doseMg, { ka: k1, ke: k3, f })
  }

  const eps = 1e-8
  const eq12 = Math.abs(k1 - k2) < eps
  const eq13 = Math.abs(k1 - k3) < eps
  const eq23 = Math.abs(k2 - k3) < eps
  const scale = doseMg * f * k1 * k2

  // Triple pole: k1 == k2 == k3 == k
  if (eq12 && eq23) {
    const val = scale * 0.5 * tau * tau * Math.exp(-k1 * tau)
    return val > 0 ? val : 0
  }

  // Double pole helper: L^-1{ 1 / ((s+r)^2 * (s+q)) }
  if (eq12) return cascadeDoublePole(tau, scale, k1, k3)
  if (eq13) return cascadeDoublePole(tau, scale, k1, k2)
  if (eq23) return cascadeDoublePole(tau, scale, k2, k1)

  const k12 = k1 - k2
  const k13 = k1 - k3
  const k23 = k2 - k3

  const term1 = Math.exp(-k1 * tau) / (k12 * k13)
  const term2 = Math.exp(-k2 * tau) / (-k12 * k23)
  const term3 = Math.exp(-k3 * tau) / (k13 * k23)

  const val = scale * (term1 + term2 + term3)
  return val > 0 ? val : 0
}

function cascadeDoublePole(tau: number, scale: number, r: number, q: number): number {
  const diff = q - r
  const val = scale * (
    (tau / diff - 1 / (diff * diff)) * Math.exp(-r * tau) +
    Math.exp(-q * tau) / (diff * diff)
  )
  return val > 0 ? val : 0
}

/**
 * Biphasic depot injection model (fast + slow release depot fractions).
 */
export function depotInjectionAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
): number {
  const fracFast = Math.min(1, Math.max(0, parameters.frac_fast ?? 0.5))
  const k1Fast = parameters.k1_fast ?? 0.1
  const k1Slow = parameters.k1_slow ?? 0.01
  const k2 = parameters.hydrolysis_k2 ?? 0
  const formationFrac = parameters.formation_frac ?? 1.0
  const k3 = parameters.depot_clearance ?? parameters.k_clear ?? 0.041

  const f = formationFrac * molarFactor
  const doseFast = doseMg * fracFast
  const doseSlow = doseMg * (1 - fracFast)

  return (
    analytic3CompartmentCascade(tau, doseFast, f, k1Fast, k2, k3) +
    analytic3CompartmentCascade(tau, doseSlow, f, k1Slow, k2, k3)
  )
}

/**
 * Oral administration of an ester prodrug (e.g. oral Estradiol Valerate).
 */
export function depotOralAmount(
  tau: number,
  doseMg: number,
  parameters: Record<string, number>,
  molarFactor: number,
): number {
  const ka = parameters.oral_ka ?? 0.5
  const ke = parameters.oral_ke ?? 0.0513
  const oralBio = parameters.oral_bioavailability ?? 0.0042
  const f = oralBio * molarFactor
  return oneCompartmentAmount(tau, doseMg, { ka, ke, f })
}
