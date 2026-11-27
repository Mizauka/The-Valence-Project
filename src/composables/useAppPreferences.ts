// ─── useAppPreferences ────────────────────────────────────────────
// Persistent UI & clinical preferences:
// 1. showJournalDrugs (default false — only visible when enabled in Settings)
// 2. hrtTarget (feminizing / masculinizing / none + customizable Low / Mid / High concentration bands)

import { ref, computed, readonly } from 'vue'

export type HrtTargetMode = 'none' | 'feminizing' | 'masculinizing'

export interface HrtTargetBands {
  lowMin: number
  lowMax: number
  midMin: number
  midMax: number
  highMin: number
  highMax: number
}

export interface HrtTargetConfig {
  mode: HrtTargetMode
  feminizing: HrtTargetBands
  masculinizing: HrtTargetBands
}

export interface ActiveHrtTarget {
  mode: Exclude<HrtTargetMode, 'none'>
  groupId: 'E2' | 'T'
  unit: 'pg/mL' | 'ng/dL'
  bands: HrtTargetBands
}

const STORAGE_KEY = 'valence-app-preferences-v1'

export const DEFAULT_FEMINIZING_BANDS: HrtTargetBands = {
  lowMin: 50,
  lowMax: 100,
  midMin: 100,
  midMax: 200,
  highMin: 200,
  highMax: 350,
}

export const DEFAULT_MASCULINIZING_BANDS: HrtTargetBands = {
  lowMin: 300,
  lowMax: 450,
  midMin: 450,
  midMax: 700,
  highMin: 700,
  highMax: 1000,
}

function cloneBands(b: HrtTargetBands): HrtTargetBands {
  return { ...b }
}

function sanitizeBands(raw: Partial<HrtTargetBands> | undefined, fallback: HrtTargetBands): HrtTargetBands {
  const num = (v: unknown, def: number) => {
    const n = typeof v === 'number' ? v : Number(v)
    return Number.isFinite(n) && n >= 0 ? n : def
  }
  return {
    lowMin: num(raw?.lowMin, fallback.lowMin),
    lowMax: num(raw?.lowMax, fallback.lowMax),
    midMin: num(raw?.midMin, fallback.midMin),
    midMax: num(raw?.midMax, fallback.midMax),
    highMin: num(raw?.highMin, fallback.highMin),
    highMax: num(raw?.highMax, fallback.highMax),
  }
}

interface StoredPrefs {
  showJournalDrugs?: boolean
  hrtTarget?: {
    mode?: HrtTargetMode
    feminizing?: Partial<HrtTargetBands>
    masculinizing?: Partial<HrtTargetBands>
  }
}

function loadPrefs(): { showJournalDrugs: boolean; hrtTarget: HrtTargetConfig } {
  const defaults = {
    showJournalDrugs: false,
    hrtTarget: {
      mode: 'none' as HrtTargetMode,
      feminizing: cloneBands(DEFAULT_FEMINIZING_BANDS),
      masculinizing: cloneBands(DEFAULT_MASCULINIZING_BANDS),
    },
  }
  if (typeof window === 'undefined') return defaults
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as StoredPrefs
    const mode: HrtTargetMode =
      parsed.hrtTarget?.mode === 'feminizing' || parsed.hrtTarget?.mode === 'masculinizing'
        ? parsed.hrtTarget.mode
        : 'none'
    return {
      showJournalDrugs: Boolean(parsed.showJournalDrugs),
      hrtTarget: {
        mode,
        feminizing: sanitizeBands(parsed.hrtTarget?.feminizing, DEFAULT_FEMINIZING_BANDS),
        masculinizing: sanitizeBands(parsed.hrtTarget?.masculinizing, DEFAULT_MASCULINIZING_BANDS),
      },
    }
  } catch {
    return defaults
  }
}

const initial = loadPrefs()
const showJournalDrugs = ref<boolean>(initial.showJournalDrugs)
const hrtTarget = ref<HrtTargetConfig>(initial.hrtTarget)

function persistPrefs(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        showJournalDrugs: showJournalDrugs.value,
        hrtTarget: hrtTarget.value,
      }),
    )
  } catch {
    // ignore storage quota errors
  }
}

const activeHrtTarget = computed<ActiveHrtTarget | null>(() => {
  if (hrtTarget.value.mode === 'feminizing') {
    return {
      mode: 'feminizing',
      groupId: 'E2',
      unit: 'pg/mL',
      bands: hrtTarget.value.feminizing,
    }
  }
  if (hrtTarget.value.mode === 'masculinizing') {
    return {
      mode: 'masculinizing',
      groupId: 'T',
      unit: 'ng/dL',
      bands: hrtTarget.value.masculinizing,
    }
  }
  return null
})

export function evaluateHrtTargetZone(
  valueInTargetUnit: number,
  bands: HrtTargetBands,
): 'below' | 'low' | 'mid' | 'high' | 'above' {
  if (valueInTargetUnit < bands.lowMin) return 'below'
  if (valueInTargetUnit < bands.lowMax) return 'low'
  if (valueInTargetUnit < bands.midMax) return 'mid'
  if (valueInTargetUnit <= bands.highMax) return 'high'
  return 'above'
}

export function useAppPreferences() {
  function setShowJournalDrugs(enabled: boolean): void {
    showJournalDrugs.value = Boolean(enabled)
    persistPrefs()
  }

  function setHrtTargetMode(mode: HrtTargetMode): void {
    hrtTarget.value = {
      ...hrtTarget.value,
      mode,
    }
    persistPrefs()
  }

  function updateHrtTargetBands(
    mode: Exclude<HrtTargetMode, 'none'>,
    patch: Partial<HrtTargetBands>,
  ): void {
    const prev = hrtTarget.value[mode]
    const next = sanitizeBands({ ...prev, ...patch }, mode === 'feminizing' ? DEFAULT_FEMINIZING_BANDS : DEFAULT_MASCULINIZING_BANDS)
    hrtTarget.value = {
      ...hrtTarget.value,
      [mode]: next,
    }
    persistPrefs()
  }

  function resetHrtTargetBands(mode: Exclude<HrtTargetMode, 'none'>): void {
    hrtTarget.value = {
      ...hrtTarget.value,
      [mode]: cloneBands(mode === 'feminizing' ? DEFAULT_FEMINIZING_BANDS : DEFAULT_MASCULINIZING_BANDS),
    }
    persistPrefs()
  }

  return {
    showJournalDrugs: readonly(showJournalDrugs),
    hrtTarget: readonly(hrtTarget),
    activeHrtTarget,
    setShowJournalDrugs,
    setHrtTargetMode,
    updateHrtTargetBands,
    resetHrtTargetBands,
  }
}
