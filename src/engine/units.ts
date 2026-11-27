import { getActiveLocale, type ValanceLocale } from '@valance-ui/vue'
import { getLocalizedRouteLabel } from '../i18n'
import type { MassConcentrationUnit } from './types'

// ─── Route Display Labels ─────────────────────────────────────────

export const ROUTE_LABELS: Record<string, string> = {
  oral: '口服',
  sublingual: '舌下',
  buccal: '颊黏膜',
  injection: '肌注/注射',
  intramuscular: '肌内注射',
  sc: '皮下注射',
  intravenous: '静脉注射',
  gel: '凝胶',
  transdermal: '透皮',
  patchapply: '贴片(贴上)',
  patchremove: '贴片(揭除)',
  pellet: '皮下埋植',
  nasal: '鼻喷',
  insufflated: '鼻吸',
  rectal: '直肠',
  smoked: '吸食',
  inhaled: '吸入',
  vaporized: '雾化',
  hbwr: '夏威夷木玫瑰籽',
  morning_glory: '牵牛花籽',
  dried: '干品',
  fresh: '鲜品',
  dry: '干品',
  wet: '湿品',
  oral_pure_: '纯品口服',
  insufflated_pure_: '纯品鼻吸',
  oral_benzedrex_: '棉芯提取口服',
}

export function formatRouteLabel(route: string, locale: ValanceLocale = getActiveLocale()): string {
  return getLocalizedRouteLabel(route, locale)
}

// ─── Dose Unit Conversion (Input Unit ↔ mg) ───────────────────────

function normalizeDoseUnitKey(unit: string): string {
  return unit.trim().toLowerCase().replace(/μ/g, 'µ')
}

/**
 * Convert a user-entered dose amount in `unit` to mg.
 * For liquid `mL` doses, uses `densityGPerMl` (default 1.0 g/mL = 1000 mg/mL).
 * For body-weight normalized units (`mg/kg`, `µg/kg`), uses `weightKg`.
 */
export function doseToMg(
  amount: number,
  unit: string,
  densityGPerMl = 1.0,
  weightKg = 60.0,
): number {
  const u = normalizeDoseUnitKey(unit)
  if (u === 'mg/kg' || u.startsWith('mg/kg ')) return amount * weightKg
  if (u === 'µg/kg' || u === 'ug/kg' || u === 'mcg/kg') return (amount * weightKg) / 1000
  if (u === 'µg/d' || u === 'ug/d' || u === 'µg/day' || u === 'ug/day') return amount / 1000
  if (u === 'g') return amount * 1000
  if (u === 'mg' || u.startsWith('mg ')) return amount
  if (u === 'µg' || u === 'ug' || u === 'mcg') return amount / 1000
  if (u === 'ng') return amount / 1_000_000
  if (u === 'pg') return amount / 1_000_000_000
  if (u === 'ml') return amount * densityGPerMl * 1000
  return amount
}

/**
 * Convert stored dose amount in mg back to the display unit.
 */
export function mgToDoseUnit(
  amountMg: number,
  unit: string,
  densityGPerMl = 1.0,
  weightKg = 60.0,
): number {
  const u = normalizeDoseUnitKey(unit)
  if (u === 'mg/kg' || u.startsWith('mg/kg ')) return weightKg > 0 ? amountMg / weightKg : amountMg
  if (u === 'µg/kg' || u === 'ug/kg' || u === 'mcg/kg') return weightKg > 0 ? (amountMg * 1000) / weightKg : amountMg * 1000
  if (u === 'µg/d' || u === 'ug/d' || u === 'µg/day' || u === 'ug/day') return amountMg * 1000
  if (u === 'g') return amountMg / 1000
  if (u === 'mg' || u.startsWith('mg ')) return amountMg
  if (u === 'µg' || u === 'ug' || u === 'mcg') return amountMg * 1000
  if (u === 'ng') return amountMg * 1_000_000
  if (u === 'pg') return amountMg * 1_000_000_000
  if (u === 'ml') return amountMg / (densityGPerMl * 1000)
  return amountMg
}

// ─── Concentration Unit Conversion ────────────────────────────────

/**
 * Factor to convert mg/mL (the raw simulation ratio total_mg / vd_ml) into `unit`.
 * Note: 1 mg/mL = 1 g/L = 100 mg/dL = 0.1 % BAC = 1000 mg/L = 1e6 ng/mL = 1e8 ng/dL = 1e9 pg/mL.
 */
export function mgPerMlToUnitFactor(unit: string, molecularWeight = 0): number {
  const u = normalizeUnitKey(unit)
  switch (u) {
    case 'pg/ml': return 1e9
    case 'ng/ml': return 1e6
    case 'ng/dl': return 1e8
    case 'µg/ml':
    case 'ug/ml':
    case 'mg/l': return 1e3
    case 'mg/dl': return 1e2
    case 'g/l': return 1
    case '% bac':
    case '%bac':
    case 'bac': return 0.1
    case 'µg/l':
    case 'ug/l': return 1e6 // 1 µg/L == 1 ng/mL
    case 'ng/l': return 1e9 // 1 ng/L == 1 pg/mL
    case 'pmol/l':
      // 1 mg/mL = 1e9 pg/mL; pg/mL * (1000 / MW) = pmol/L
      return molecularWeight > 0 ? 1e12 / molecularWeight : 1e9
    case 'nmol/l':
      // 1 mg/mL = 1e6 ng/mL; ng/mL * (1000 / MW) = nmol/L
      return molecularWeight > 0 ? 1e9 / molecularWeight : 1e6
    case 'µmol/l':
    case 'umol/l':
      return molecularWeight > 0 ? 1e6 / molecularWeight : 1e3
    default:
      return 1e3 // default mg/L
  }
}

export function normalizeUnitKey(unit: string): string {
  return unit.trim().toLowerCase().replace(/μ/g, 'µ')
}

/**
 * Convert a concentration value from `fromUnit` to `toUnit`.
 * Uses `molecularWeight` (g/mol) whenever converting between mass and molar units.
 */
export function convertConcentration(
  value: number,
  fromUnit: string,
  toUnit: string,
  molecularWeight = 0,
): number {
  if (!Number.isFinite(value)) return 0
  const fromKey = normalizeUnitKey(fromUnit)
  const toKey = normalizeUnitKey(toUnit)
  if (fromKey === toKey) return value

  // Use E2 MW (272.38) as fallback ONLY if molar conversion is requested with unknown MW
  const mw = molecularWeight > 0 ? molecularWeight : 272.38
  const fromFactor = mgPerMlToUnitFactor(fromKey, mw)
  const toFactor = mgPerMlToUnitFactor(toKey, mw)
  if (fromFactor <= 0) return value
  return (value / fromFactor) * toFactor
}

// ─── Smart Display Unit Selection for Charting ────────────────────

const MASS_UNITS: MassConcentrationUnit[] = ['pg/mL', 'ng/mL', 'ng/dL', 'µg/mL', 'mg/L', 'mg/dL']

/**
 * Given a peak value in `nativeUnit`, pick the best human-readable mass unit
 * (and scaling factor relative to `nativeUnit`) so values sit cleanly in [1, 1000).
 * If `targetMax` is provided (for multi-substance chart alignment), prefers a unit
 * whose peak falls comfortably within the chart's Y-axis scale.
 */
export function autoPickConcentrationUnit(
  peakInNative: number,
  nativeUnit: string,
  targetMax?: number,
): { unit: MassConcentrationUnit; factor: number } {
  const nativeKey = normalizeUnitKey(nativeUnit)
  const safeNative = (MASS_UNITS.find(u => normalizeUnitKey(u) === nativeKey) ?? 'mg/L') as MassConcentrationUnit
  if (!Number.isFinite(peakInNative) || peakInNative <= 0) {
    return { unit: safeNative, factor: 1 }
  }

  // Keep clinical deciliter units intact unless multi-series targetMax forces alignment
  if (!targetMax) {
    if (safeNative === 'ng/dL' && peakInNative >= 1 && peakInNative < 10000) {
      return { unit: 'ng/dL', factor: 1 }
    }
    if (safeNative === 'mg/dL' && peakInNative >= 0.5 && peakInNative < 2000) {
      return { unit: 'mg/dL', factor: 1 }
    }
  }

  // Unique scaling candidates (note µg/mL and mg/L have identical numeric scale)
  const candidates: MassConcentrationUnit[] = ['pg/mL', 'ng/mL', 'ng/dL', 'µg/mL', 'mg/L', 'mg/dL']

  if (targetMax && targetMax > 0) {
    let best: { unit: MassConcentrationUnit; factor: number; score: number } | null = null
    for (const u of candidates) {
      const factor = convertConcentration(1, safeNative, u)
      const scaled = peakInNative * factor
      if (scaled <= 0) continue
      const ratio = scaled / targetMax
      // Prefer scaled peak in [0.05 * targetMax, 1.2 * targetMax]
      const inRange = ratio >= 0.05 && ratio <= 1.2
      const dist = Math.abs(Math.log10(Math.max(ratio, 1e-9)) - Math.log10(0.45))
      const score = (inRange ? 0 : 10) + dist
      if (!best || score < best.score) {
        best = { unit: u, factor, score }
      }
    }
    if (best) return { unit: best.unit, factor: best.factor }
  }

  // Standalone readable range [1, 1000)
  for (const u of ['pg/mL', 'ng/mL', 'mg/L'] as MassConcentrationUnit[]) {
    const factor = convertConcentration(1, safeNative, u)
    const scaled = peakInNative * factor
    if (scaled >= 1 && scaled < 1000) {
      return { unit: u, factor }
    }
  }

  const mgFactor = convertConcentration(1, safeNative, 'mg/L')
  if (peakInNative * mgFactor >= 1000) {
    return { unit: 'mg/L', factor: mgFactor }
  }
  const pgFactor = convertConcentration(1, safeNative, 'pg/mL')
  return { unit: 'pg/mL', factor: pgFactor }
}

/**
 * Format a concentration value cleanly with automatic unit promotion/demotion.
 */
export function formatConcentration(value: number, nativeUnit: string): string {
  if (!Number.isFinite(value) || value <= 0) return `0 ${nativeUnit || 'mg/L'}`
  const { unit, factor } = autoPickConcentrationUnit(value, nativeUnit)
  const scaled = value * factor
  const formatted =
    scaled >= 100 ? scaled.toFixed(1)
    : scaled >= 10 ? scaled.toFixed(1)
    : scaled >= 1 ? scaled.toFixed(2)
    : scaled.toFixed(3)
  return `${formatted} ${unit}`
}

/**
 * Format a dose amount cleanly (trimming trailing zeros).
 */
export function formatDoseAmount(amount: number): string {
  if (!Number.isFinite(amount)) return '0'
  if (Math.abs(amount - Math.round(amount)) < 1e-6) return String(Math.round(amount))
  if (amount >= 10) return Number(amount.toFixed(2)).toString()
  return Number(amount.toFixed(3)).toString()
}
