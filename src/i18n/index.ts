import { computed, watch } from 'vue'
import { useLocale, getActiveLocale, type ValanceLocale } from '@valance-ui/vue'
import type { EffectPhase } from '../engine/pd/effectCurve'
import type { DrugRecord } from '../engine/types'
import type { TvpMessages } from './types'
import { TVP_ZH_CN } from './zh-CN'
import { TVP_ZH_TW } from './zh-TW'
import { TVP_EN } from './en'
import { TVP_JA } from './ja'

export type { TvpMessages, CreditEntryText } from './types'

export const TVP_MESSAGES: Record<ValanceLocale, TvpMessages> = {
  'zh-CN': TVP_ZH_CN,
  'zh-TW': TVP_ZH_TW,
  en: TVP_EN,
  ja: TVP_JA,
}

export function getTvpMessages(loc: ValanceLocale = getActiveLocale()): TvpMessages {
  return TVP_MESSAGES[loc] ?? TVP_ZH_CN
}

export function useTvpI18n() {
  const { locale, localePreference, localeOptions, setLocale, cycleLocale } = useLocale()
  const t = computed<TvpMessages>(() => getTvpMessages(locale.value))

  watch(
    () => t.value.meta.documentTitle,
    (title) => {
      if (typeof document !== 'undefined') {
        document.title = title
      }
    },
    { immediate: true }
  )

  return {
    t,
    locale,
    localePreference,
    localeOptions,
    setLocale,
    cycleLocale,
  }
}

export function getLocalizedRouteLabel(route: string, loc: ValanceLocale = getActiveLocale()): string {
  const key = (route || '').toLowerCase()
  const dict = getTvpMessages(loc).routes
  return dict[key] ?? route
}

export function getLocalizedEffectPhaseLabel(phase: EffectPhase, loc: ValanceLocale = getActiveLocale()): string {
  return getTvpMessages(loc).effectPhases[phase] ?? phase
}

export interface DrugNameLike {
  drug_id?: string
  drugId?: string
  name: string
  zh_name?: string
  zhName?: string
}

/**
 * Resolve primary localized display name for any built-in HRT, Journal, or custom drug.
 * Preserves English/original scientific name when localized translation does not exist.
 */
export function getDrugPrimaryName(
  drug: DrugNameLike | null | undefined,
  loc: ValanceLocale = getActiveLocale(),
): string {
  if (!drug) return ''
  const id = drug.drug_id || drug.drugId || ''
  const zh = drug.zh_name || drug.zhName || ''
  const msg = getTvpMessages(loc)
  if (id && msg.hrtDrugNames[id]) {
    return msg.hrtDrugNames[id]!
  }
  if (loc === 'en') {
    return drug.name || zh || id
  }
  if (loc === 'ja') {
    // 3,041 Journal substances use standard international English/chemical names in Japanese pharmacology
    // unless explicitly mapped in hrtDrugNames
    return drug.name || zh || id
  }
  // zh-CN and zh-TW prefer Chinese name when available, falling back to English name
  return zh || drug.name || id
}

/**
 * Optional secondary name shown beside the primary name (e.g. English name next to Chinese/Japanese).
 */
export function getDrugSecondaryName(
  drug: DrugNameLike | null | undefined,
  loc: ValanceLocale = getActiveLocale(),
): string {
  if (!drug) return ''
  const primary = getDrugPrimaryName(drug, loc)
  const fallback = drug.name || ''
  if (fallback && fallback !== primary) {
    return fallback
  }
  return ''
}

export function resolveDisplayDrugName(
  drugId: string,
  fallbackName: string,
  allDrugs: readonly DrugRecord[],
  loc: ValanceLocale = getActiveLocale(),
): string {
  const found = allDrugs.find((d) => d.drug_id === drugId)
  if (found) return getDrugPrimaryName(found, loc)
  const msg = getTvpMessages(loc)
  if (drugId && msg.hrtDrugNames[drugId]) return msg.hrtDrugNames[drugId]!
  return fallbackName || drugId
}
