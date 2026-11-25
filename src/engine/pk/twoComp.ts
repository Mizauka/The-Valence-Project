import { oneCompartmentAmount } from './oneComp'

/**
 * Two-compartment linear extravascular pharmacokinetic model.
 *
 * Micro-rate constants:
 *   ka  : absorption rate constant (h^-1)
 *   k10 : central elimination rate constant (h^-1)
 *   k12 : central -> peripheral transfer rate constant (h^-1)
 *   k21 : peripheral -> central transfer rate constant (h^-1)
 *
 * Characteristic equation for macro-rate constants alpha > beta > 0:
 *   lambda^2 - (k10 + k12 + k21) * lambda + k10 * k21 = 0
 *   alpha + beta = k10 + k12 + k21
 *   alpha * beta = k10 * k21
 *
 * When terminal half-life t_{1/2,beta} is provided along with k12 and k21 (with k21 > beta):
 *   beta = ln(2) / half_life
 *   k10  = beta * (k12 + k21 - beta) / (k21 - beta)
 *   alpha = k10 + k12 + k21 - beta
 */

export interface TwoCompartmentParams {
  f: number
  ka: number
  alpha: number
  beta: number
  k21: number
  isOneCompDegenerate: boolean
}

export function createTwoCompartment(params: Record<string, number>): TwoCompartmentParams {
  const halfLife = params.half_life ?? 0
  const f = params.bioavailability !== undefined && params.bioavailability > 0
    ? params.bioavailability
    : 1.0
  const ka = params.ka !== undefined && params.ka > 0 ? params.ka : 0.6
  const k12 = params.k12 !== undefined && params.k12 >= 0 ? params.k12 : 0
  const k21 = params.k21 !== undefined && params.k21 >= 0 ? params.k21 : 0.04

  // If peripheral transfer k12 == 0 or k21 == 0, model strictly reduces to 1-compartment
  if (k12 <= 1e-12 || k21 <= 1e-12) {
    const ke = halfLife > 0
      ? Math.LN2 / halfLife
      : (params.k10 ?? params.k_clear ?? 0.01579)
    return { f, ka, alpha: ke, beta: ke, k21: ke, isOneCompDegenerate: true }
  }

  // Case 1: Explicit micro-constant k10 provided (and no terminal half-life override)
  if (params.k10 !== undefined && params.k10 > 0 && halfLife <= 0) {
    const k10 = params.k10
    const s = k10 + k12 + k21
    const p = k10 * k21
    const disc = Math.sqrt(Math.max(0, s * s - 4 * p))
    const alpha = 0.5 * (s + disc)
    const beta = 0.5 * (s - disc)
    return { f, ka, alpha, beta, k21, isOneCompDegenerate: false }
  }

  // Case 2: Terminal half-life specifies beta = ln(2) / half_life
  const betaTarget = halfLife > 0 ? Math.LN2 / halfLife : 0.01579

  if (k21 > betaTarget + 1e-9) {
    // Exact inverse of characteristic equation: k10 = beta * (k12 + k21 - beta) / (k21 - beta)
    const k10 = (betaTarget * (k12 + k21 - betaTarget)) / (k21 - betaTarget)
    const s = k10 + k12 + k21
    const p = k10 * k21
    const disc = Math.sqrt(Math.max(0, s * s - 4 * p))
    const alpha = 0.5 * (s + disc)
    const beta = 0.5 * (s - disc)
    return { f, ka, alpha, beta, k21, isOneCompDegenerate: false }
  }

  // Fallback when k21 <= betaTarget: treat betaTarget as k10 micro-constant
  const k10 = betaTarget
  const s = k10 + k12 + k21
  const p = k10 * k21
  const disc = Math.sqrt(Math.max(0, s * s - 4 * p))
  const alpha = 0.5 * (s + disc)
  const beta = 0.5 * (s - disc)
  return { f, ka, alpha, beta, k21, isOneCompDegenerate: false }
}

/**
 * Evaluate exact central-compartment drug amount A_c(tau) in mg.
 * Laplace transform:
 *   A_c(s) = D * F * ka * (s + k21) / ((s + ka) * (s + alpha) * (s + beta))
 */
export function twoCompartmentAmount(
  tau: number,
  doseMg: number,
  model: TwoCompartmentParams,
): number {
  if (tau < 0 || doseMg <= 0 || model.f <= 0 || model.ka <= 0) return 0

  if (model.isOneCompDegenerate) {
    return oneCompartmentAmount(tau, doseMg, { ka: model.ka, ke: model.beta, f: model.f })
  }

  const { f, ka, alpha, beta, k21 } = model
  const eps = 1e-8
  const scale = doseMg * f * ka

  const eqKaAlpha = Math.abs(ka - alpha) < eps
  const eqKaBeta = Math.abs(ka - beta) < eps
  const eqAlphaBeta = Math.abs(alpha - beta) < eps

  // Exact confluent cases via inverse Laplace of (s + k21) / ((s+r1)^2 (s+r2))
  if (eqKaAlpha && eqAlphaBeta) {
    const r = ka
    const val = scale * Math.exp(-r * tau) * (tau + 0.5 * (k21 - r) * tau * tau)
    return val > 0 ? val : 0
  }

  if (eqKaAlpha) {
    return twoCompDoublePole(tau, scale, k21, ka, beta)
  }
  if (eqKaBeta) {
    return twoCompDoublePole(tau, scale, k21, ka, alpha)
  }
  if (eqAlphaBeta) {
    return twoCompDoublePole(tau, scale, k21, alpha, ka)
  }

  // Distinct poles: standard tri-exponential partial fractions
  const a = (k21 - ka) / ((alpha - ka) * (beta - ka))
  const b = (k21 - alpha) / ((ka - alpha) * (beta - alpha))
  const c = (k21 - beta) / ((ka - beta) * (alpha - beta))

  const val = scale * (a * Math.exp(-ka * tau) + b * Math.exp(-alpha * tau) + c * Math.exp(-beta * tau))
  return val > 0 ? val : 0
}

/**
 * Inverse Laplace of scale * (s + k21) / ((s + r)^2 * (s + q)) for r != q.
 */
function twoCompDoublePole(tau: number, scale: number, k21: number, r: number, q: number): number {
  const diff = q - r
  const cDouble = (k21 - r) / diff
  const cSingleQ = (k21 - q) / (diff * diff)
  const cSingleR = -cSingleQ
  const val = scale * (
    (cDouble * tau + cSingleR) * Math.exp(-r * tau) +
    cSingleQ * Math.exp(-q * tau)
  )
  return val > 0 ? val : 0
}
