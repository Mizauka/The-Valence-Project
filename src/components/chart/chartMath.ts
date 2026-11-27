/**
 * Shared pure geometry & formatting helpers for Valence SVG charts
 * (ValenceChart PK curves and EffectChart perceived-effect curves).
 */
import { getActiveLocale, type ValanceLocale } from '@valance-ui/vue'
import { getTvpMessages } from '../../i18n'

export interface TimeTick {
  timeH: number
  x: number
  label: string
  isMajor: boolean
}

export function buildTimeAxisTicks(
  minH: number,
  maxH: number,
  padLeft: number,
  plotW: number,
  isMobile: boolean,
  monthTickFormatter: (month: number) => string = getTvpMessages().valenceChart.monthTick,
): TimeTick[] {
  const spanH = Math.max(0.5, maxH - minH)
  const targetCount = isMobile ? 4 : Math.max(5, Math.floor(plotW / 115))
  const rawStep = spanH / targetCount
  const niceSteps = [0.5, 1, 2, 3, 4, 6, 12, 24, 48, 72, 120, 168, 336, 720]
  const stepH = niceSteps.find(s => s >= rawStep) ?? Math.ceil(rawStep / 24) * 24

  const tzOffsetH = new Date().getTimezoneOffset() / 60
  const localMin = minH - tzOffsetH
  const firstLocal = Math.ceil(localMin / stepH) * stepH
  const firstH = firstLocal + tzOffsetH

  const mapX = (t: number) => padLeft + ((t - minH) / spanH) * plotW
  const ticks: TimeTick[] = []
  let prevDay = -1

  for (let t = firstH; t <= maxH + 1e-6; t += stepH) {
    const x = mapX(t)
    if (x < padLeft - 2 || x > padLeft + plotW + 2) continue
    const dt = new Date(t * 3_600_000)
    const dayKey = dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate()
    const isNewDay = dayKey !== prevDay
    prevDay = dayKey

    let label: string
    if (stepH < 24) {
      const hh = String(dt.getHours()).padStart(2, '0')
      const mm = String(dt.getMinutes()).padStart(2, '0')
      label = isNewDay ? `${dt.getMonth() + 1}/${dt.getDate()} ${hh}:${mm}` : `${hh}:${mm}`
    } else if (dt.getDate() === 1) {
      label = monthTickFormatter(dt.getMonth() + 1)
    } else {
      label = `${dt.getMonth() + 1}/${dt.getDate()}`
    }
    ticks.push({ timeH: t, x, label, isMajor: dt.getDate() === 1 })
  }
  return ticks
}

export function decimateVisibleIndices(
  timeH: readonly number[],
  values: readonly number[],
  range: [number, number],
  plotW: number,
): number[] {
  const [minH, maxH] = range
  const margin = (maxH - minH) * 0.08
  const lo = minH - margin
  const hi = maxH + margin

  let start = 0
  while (start < timeH.length && timeH[start]! < lo) start++
  let end = start
  while (end < timeH.length && timeH[end]! <= hi) end++
  if (end < timeH.length) end++

  const count = end - start
  if (count <= 0) return []

  const maxBuckets = Math.max(180, Math.min(420, Math.ceil(plotW * 0.85)))
  if (count <= maxBuckets * 2) {
    const out: number[] = new Array(count)
    for (let k = 0; k < count; k++) out[k] = start + k
    return out
  }

  const out: number[] = [start]
  const bucketSize = count / maxBuckets
  for (let b = 0; b < maxBuckets; b++) {
    const bStart = start + Math.floor(b * bucketSize)
    const bEnd = Math.min(end, start + Math.floor((b + 1) * bucketSize))
    if (bStart >= bEnd) continue
    let minIdx = bStart
    let maxIdx = bStart
    let minV = values[bStart]!
    let maxV = minV
    for (let i = bStart + 1; i < bEnd; i++) {
      const v = values[i]!
      if (v < minV) { minV = v; minIdx = i }
      if (v > maxV) { maxV = v; maxIdx = i }
    }
    if (minIdx <= maxIdx) {
      if (out[out.length - 1] !== minIdx) out.push(minIdx)
      if (maxIdx !== minIdx) out.push(maxIdx)
    } else {
      if (out[out.length - 1] !== maxIdx) out.push(maxIdx)
      out.push(minIdx)
    }
  }
  if (out[out.length - 1] !== end - 1) out.push(end - 1)
  return out
}

export function formatDurationCompact(hours: number, locale: ValanceLocale = getActiveLocale()): string {
  if (!Number.isFinite(hours) || hours <= 0) return ''
  const dFmt = getTvpMessages(locale).effectChart.duration
  const mins = Math.round(hours * 60)
  if (mins < 60) return dFmt.min(mins)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h >= 24) {
    const d = Math.floor(h / 24)
    const remH = h % 24
    return remH > 0 ? dFmt.dayHour(d, remH) : dFmt.day(d)
  }
  return m > 0 ? dFmt.hourMin(h, m) : dFmt.hour(h)
}
