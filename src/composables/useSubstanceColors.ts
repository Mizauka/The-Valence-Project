// ─── useSubstanceColors ───────────────────────────────────────────
// Assigns a calm, well-separated random color to each substance on first use,
// persists user overrides, and keeps PK charts, Effect charts, and KPI cards in sync.

import { ref, readonly } from 'vue'
import { hslToHex, hexToHsl } from '@valance-ui/vue'
import type { DrugRecord } from '../engine'

const STORAGE_KEY = 'valence-substance-colors-v3'

export interface NamedColorSwatch {
  hex: string
  zh: string
  en: string
  familyZh: string
  familyEn: string
}

export interface ColorPaletteFamily {
  id: string
  zh: string
  en: string
  swatches: NamedColorSwatch[]
}

const FAMILY_SEEDS: ReadonlyArray<{
  id: string
  zh: string
  en: string
  hue: number
  sat: number
}> = [
  { id: 'rose', zh: '玫瑰红', en: 'Rose', hue: 348, sat: 48 },
  { id: 'coral', zh: '珊瑚红', en: 'Coral', hue: 8, sat: 50 },
  { id: 'amber', zh: '琥珀橘', en: 'Amber', hue: 28, sat: 52 },
  { id: 'ochre', zh: '暖金黄', en: 'Ochre', hue: 44, sat: 46 },
  { id: 'olive', zh: '橄榄绿', en: 'Olive', hue: 78, sat: 36 },
  { id: 'sage', zh: '松柏绿', en: 'Sage', hue: 142, sat: 38 },
  { id: 'teal', zh: '青黛绿', en: 'Teal', hue: 174, sat: 42 },
  { id: 'cerulean', zh: '湖水蓝', en: 'Cerulean', hue: 198, sat: 46 },
  { id: 'cobalt', zh: '钴蓝', en: 'Cobalt', hue: 218, sat: 48 },
  { id: 'indigo', zh: '靛青', en: 'Indigo', hue: 244, sat: 42 },
  { id: 'violet', zh: '薰衣草紫', en: 'Violet', hue: 272, sat: 40 },
  { id: 'plum', zh: '梅子紫红', en: 'Plum', hue: 312, sat: 38 },
  { id: 'slate', zh: '莫兰迪灰', en: 'Morandi Slate', hue: 212, sat: 16 },
]

const STEP_LABELS: ReadonlyArray<{ zh: string; en: string; l: number; sDelta: number }> = [
  { zh: '浅', en: 'Light', l: 74, sDelta: -4 },
  { zh: '柔', en: 'Soft', l: 66, sDelta: -1 },
  { zh: '正', en: 'Mid', l: 58, sDelta: 2 },
  { zh: '沉', en: 'Muted', l: 50, sDelta: 0 },
  { zh: '深', en: 'Deep', l: 42, sDelta: -2 },
  { zh: '暗', en: 'Dark', l: 34, sDelta: -4 },
]

export const COLOR_PALETTE_FAMILIES: readonly ColorPaletteFamily[] = FAMILY_SEEDS.map(fam => ({
  id: fam.id,
  zh: fam.zh,
  en: fam.en,
  swatches: STEP_LABELS.map(step => {
    const s = Math.max(10, Math.min(62, fam.sat + step.sDelta))
    const hex = hslToHex(fam.hue, s, step.l).toUpperCase()
    return {
      hex,
      zh: `${step.zh}${fam.zh}`,
      en: `${step.en} ${fam.en}`,
      familyZh: fam.zh,
      familyEn: fam.en,
    }
  }),
}))

export const ALL_NAMED_SWATCHES: readonly NamedColorSwatch[] = COLOR_PALETTE_FAMILIES.flatMap(f => f.swatches)

function loadColorMap(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const clean: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) {
        clean[k] = v.toUpperCase()
      }
    }
    return clean
  } catch {
    return {}
  }
}

const colorMap = ref<Record<string, string>>(loadColorMap())

function persistColors(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(colorMap.value))
  } catch {
    // ignore storage quota errors
  }
}

function circularHueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/**
 * Generate a calm, low-glare, well-separated random hex color (Morandi/editorial tone)
 * with moderate saturation (40–54%) and balanced lightness (42–50%).
 */
function pickDistinctRandomHex(existingColors: string[]): string {
  const existingHues = existingColors
    .filter(c => /^#[0-9a-fA-F]{6}$/.test(c))
    .map(c => hexToHsl(c).h)

  let bestHue = Math.floor(Math.random() * 360)
  let bestDist = -1

  const candidates = existingHues.length > 0 ? 18 : 1
  for (let i = 0; i < candidates; i++) {
    const h = Math.floor(Math.random() * 360)
    if (existingHues.length === 0) {
      bestHue = h
      break
    }
    let minDist = 360
    for (const eh of existingHues) {
      const dist = circularHueDistance(h, eh)
      if (dist < minDist) minDist = dist
    }
    if (minDist > bestDist) {
      bestDist = minDist
      bestHue = h
    }
  }

  const s = 42 + Math.floor(Math.random() * 13) // 42% - 54% (soft, non-neon)
  const l = 52 + Math.floor(Math.random() * 9)  // 52% - 60% (bright & airy)
  return hslToHex(bestHue, s, l).toUpperCase()
}

/**
 * Canonical color key shared 1:1 across PK curves, Effect curves, KPI cards, and Color Manager.
 * Always prioritizes `group_id || drug_id` so PK (`SimulationOutput.group_id`) and Effect (`EffectSeries.drugId`)
 * resolve to the exact same key (e.g. `'E2'` for hormone esters, `'journal_dextromethorphan'` for DXM).
 */
export function resolveSubstanceColorKey(
  input:
    | Pick<DrugRecord, 'drug_id' | 'name' | 'group_id'>
    | { groupId?: string; drugId?: string; name?: string }
    | string,
): string {
  if (typeof input === 'string') return input.trim() || 'unknown'
  if ('drug_id' in input) {
    return (input.group_id || input.drug_id || input.name || 'unknown').trim()
  }
  return (input.groupId || input.drugId || input.name || 'unknown').trim()
}

export function getSubstanceColor(key: string): string {
  const k = key.trim() || 'unknown'
  const existing = colorMap.value[k]
  if (existing) return existing
  const fresh = pickDistinctRandomHex(Object.values(colorMap.value))
  colorMap.value = { ...colorMap.value, [k]: fresh }
  persistColors()
  return fresh
}

export function useSubstanceColors() {
  function setSubstanceColor(key: string, hex: string): void {
    const k = key.trim()
    if (!k) return
    const normalized = hex.trim().toUpperCase()
    if (!/^#[0-9A-F]{6}$/.test(normalized)) return
    colorMap.value = { ...colorMap.value, [k]: normalized }
    persistColors()
  }

  function randomizeSubstanceColor(key: string): string {
    const k = key.trim()
    if (!k) return '#C25970'
    const others = Object.entries(colorMap.value)
      .filter(([ek]) => ek !== k)
      .map(([, v]) => v)
    const fresh = pickDistinctRandomHex(others)
    colorMap.value = { ...colorMap.value, [k]: fresh }
    persistColors()
    return fresh
  }

  function randomizeAllColors(keys: string[]): void {
    const next: Record<string, string> = { ...colorMap.value }
    const assigned: string[] = []
    for (const rawKey of keys) {
      const k = rawKey.trim()
      if (!k) continue
      const fresh = pickDistinctRandomHex(assigned)
      next[k] = fresh
      assigned.push(fresh)
    }
    colorMap.value = next
    persistColors()
  }

  return {
    colorMap: readonly(colorMap),
    getSubstanceColor,
    setSubstanceColor,
    randomizeSubstanceColor,
    randomizeAllColors,
    resolveSubstanceColorKey,
  }
}
