// ─── Local Date / Time Utilities ──────────────────────────────────
// Avoids toISOString() UTC-offset bugs for datetime-local inputs.

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** Format a JS timestamp (ms) into local "YYYY-MM-DDTHH:mm" for <input type="datetime-local">. */
export function toLocalDateTimeInput(ms: number = Date.now()): string {
  const d = new Date(ms)
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  )
}

/** Parse a local "YYYY-MM-DDTHH:mm" string into Unix epoch hours (NaN if invalid). */
export function fromLocalDateTimeInputToHours(value: string): number {
  if (!value) return NaN
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms / 3_600_000 : NaN
}

/** Format epoch hours into readable local "YYYY/MM/DD HH:mm". */
export function formatEpochHours(hours: number): string {
  if (!Number.isFinite(hours)) return '--'
  const d = new Date(hours * 3_600_000)
  return (
    `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  )
}

/** Format epoch ms into compact "M/D HH:mm". */
export function formatCompactDateTime(ms: number): string {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** Format epoch seconds into local date group label "YYYY/MM/DD". */
export function formatDateGroup(epochSec: number): string {
  const d = new Date(epochSec * 1000)
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`
}

/** Format epoch seconds into "HH:mm". */
export function formatTimeHM(epochSec: number): string {
  const d = new Date(epochSec * 1000)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
