/**
 * One-compartment first-order extravascular pharmacokinetic model (Bateman equation).
 *
 * dA_gut/dt = -ka * A_gut
 * dA_c/dt   =  ka * A_gut - ke * A_c
 *
 * Analytical solution:
 *   ka != ke: A_c(t) = D * F * (ka / (ka - ke)) * (exp(-ke * t) - exp(-ka * t))
 *   ka == ke: A_c(t) = D * F * ka * t * exp(-ke * t)
 */

export interface OneCompartmentParams {
  ka: number
  ke: number
  f: number
}

export function createOneCompartment(params: Record<string, number>): OneCompartmentParams {
  const halfLife = params.half_life ?? 0
  const ka = params.ka !== undefined && params.ka > 0 ? params.ka : 0.32
  const f = params.bioavailability !== undefined && params.bioavailability > 0
    ? params.bioavailability
    : 1.0
  const ke = halfLife > 0
    ? Math.LN2 / halfLife
    : (params.k_clear !== undefined && params.k_clear > 0 ? params.k_clear : 0.41)

  return { ka, ke, f }
}

export function oneCompartmentAmount(
  tau: number,
  doseMg: number,
  model: OneCompartmentParams,
): number {
  if (tau < 0 || doseMg <= 0 || model.f <= 0 || model.ka <= 0) return 0
  const { ka, ke, f } = model

  if (Math.abs(ka - ke) < 1e-9) {
    return Math.max(0, doseMg * f * ka * tau * Math.exp(-ke * tau))
  }
  const val = (doseMg * f * ka) / (ka - ke) * (Math.exp(-ke * tau) - Math.exp(-ka * tau))
  return val > 0 ? val : 0
}
