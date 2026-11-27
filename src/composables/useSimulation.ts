// ─── useSimulation ────────────────────────────────────────────────
// Reactive singleton simulation cache synced automatically via engineRevision.

import { effectScope, ref, readonly, shallowRef, watch } from 'vue'
import {
  isEngineReady,
  runSimulation,
  runSimulationSync,
  getCalibrationBand,
  getCalibrationBandSync,
  engineRevision,
} from '../services/engineStore'
import {
  interpolateConcentration,
  type CalibrationBand,
  type SimulationOutput,
} from '../engine'
import { getTvpMessages } from '../i18n'

export interface SubstanceSummary {
  name: string
  zhName?: string
  groupId: string
  unit: string
  peak: number
  peakTimeH: number
  current: number
  hasCalibration: boolean
  calibratedCurrent: number | null
  calibratedPeak: number | null
}

const rawResults = shallowRef<SimulationOutput[]>([])
const calibrationBands = shallowRef<Map<string, CalibrationBand>>(new Map())
const summaries = shallowRef<SubstanceSummary[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
let _lastRevision = -1
let _runToken = 0
let _watcherInstalled = false

function buildSummaries(
  raw: SimulationOutput[],
  bands: Map<string, CalibrationBand>,
): SubstanceSummary[] {
  const nowH = Date.now() / 3_600_000
  return raw.map(r => {
    let peak = 0
    let peakIdx = 0
    for (let i = 0; i < r.concentrations.length; i++) {
      const v = r.concentrations[i]!
      if (v > peak) {
        peak = v
        peakIdx = i
      }
    }
    const peakTimeH = r.time_h[peakIdx] ?? nowH
    const current = interpolateConcentration(r.time_h, r.concentrations, nowH) ?? 0
    const band = bands.get(r.drug_name)
    let calibratedPeak: number | null = null
    let calibratedCurrent: number | null = null
    if (band && band.calibrated.length === r.time_h.length) {
      let cPeak = 0
      for (let i = 0; i < band.calibrated.length; i++) {
        const v = band.calibrated[i]!
        if (v > cPeak) cPeak = v
      }
      calibratedPeak = cPeak
      calibratedCurrent = interpolateConcentration(r.time_h, band.calibrated, nowH)
    }

    return {
      name: r.drug_name,
      ...(r.zh_name ? { zhName: r.zh_name } : {}),
      groupId: r.group_id,
      unit: r.display_unit || 'mg/L',
      peak,
      peakTimeH,
      current,
      hasCalibration: Boolean(band),
      calibratedCurrent,
      calibratedPeak,
    }
  })
}

function syncFromEngine(): void {
  const rev = engineRevision.value
  _runToken += 1
  error.value = null
  loading.value = false
  try {
    const raw = runSimulationSync()
    const bandMap = new Map<string, CalibrationBand>()
    for (const sim of raw) {
      if (!sim.drug_name || sim.time_h.length === 0) continue
      const band = getCalibrationBandSync(sim)
      if (band) bandMap.set(sim.drug_name, band)
    }
    rawResults.value = raw
    calibrationBands.value = bandMap
    summaries.value = buildSummaries(raw, bandMap)
    _lastRevision = rev
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : getTvpMessages().errors.simulationFailed
  }
}

async function simulate(force = false): Promise<void> {
  if (isEngineReady()) {
    const rev = engineRevision.value
    if (!force && rev === _lastRevision && rawResults.value.length > 0) return
    syncFromEngine()
    return
  }

  const rev = engineRevision.value
  if (!force && rev === _lastRevision && rawResults.value.length > 0) return

  const token = ++_runToken
  loading.value = true
  error.value = null
  try {
    const raw = await runSimulation()
    if (token !== _runToken) return
    const bandMap = new Map<string, CalibrationBand>()
    for (const sim of raw) {
      if (!sim.drug_name || sim.time_h.length === 0) continue
      const band = await getCalibrationBand(sim)
      if (token !== _runToken) return
      if (band) bandMap.set(sim.drug_name, band)
    }
    rawResults.value = raw
    calibrationBands.value = bandMap
    summaries.value = buildSummaries(raw, bandMap)
    _lastRevision = engineRevision.value
  } catch (e: unknown) {
    if (token === _runToken) {
      error.value = e instanceof Error ? e.message : getTvpMessages().errors.simulationFailed
    }
  } finally {
    if (token === _runToken) {
      loading.value = false
    }
  }
}

export function useSimulation() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    effectScope(true).run(() => {
      watch(
        engineRevision,
        () => {
          if (isEngineReady()) {
            syncFromEngine()
          } else {
            void simulate(true)
          }
        },
        { immediate: true, flush: 'sync' },
      )
    })
  }

  return {
    rawResults: readonly(rawResults),
    calibrationBands: readonly(calibrationBands),
    summaries: readonly(summaries),
    loading: readonly(loading),
    error: readonly(error),
    simulate,
  }
}
