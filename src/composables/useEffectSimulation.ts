// ─── useEffectSimulation ──────────────────────────────────────────
// Reactive singleton store computing Journal & `journal`-tagged custom drug
// subjective perceived-effect curves synced automatically via engineRevision.

import { computed, effectScope, readonly, shallowRef, watch } from 'vue'
import {
  engineRevision,
  isEngineReady,
  runEffectSimulation,
  runEffectSimulationSync,
} from '../services/engineStore'
import { useLocale, type ValanceLocale } from '@valance-ui/vue'
import {
  evalEffectCourseAt,
  getEffectPhase,
  type EffectPhase,
  type EffectSeries,
} from '../engine'
import { getLocalizedEffectPhaseLabel } from '../i18n'

export interface EffectSummary {
  drugId: string
  name: string
  zhName?: string
  hasExactDuration: boolean
  doseCount: number
  currentIntensity: number
  peakIntensity: number
  peakTimeH: number
  overTimeH: number
  phase: EffectPhase
  phaseLabel: string
  latestRoute: string
}

const effectSeries = shallowRef<EffectSeries[]>([])
let _lastRevision = -1
let _runToken = 0
let _watcherInstalled = false

function buildEffectSummaries(list: readonly EffectSeries[], locale: ValanceLocale): EffectSummary[] {
  const nowH = Date.now() / 3_600_000
  return list.map((s) => {
    const latest = s.doses[s.doses.length - 1]
    const first = s.doses[0]

    // Evaluate combined Bliss-independent intensity at current time
    let survivalNow = 1.0
    let activeDose = latest
    for (const d of s.doses) {
      const tau = nowH - d.timeH
      if (tau >= 0 && tau <= d.course.overH) {
        const y = evalEffectCourseAt(tau, d.course)
        survivalNow *= 1 - Math.min(1, y)
        activeDose = d
      }
    }
    const currentIntensity = Math.min(1, Math.max(0, 1 - survivalNow))

    let peakIntensity = 0
    let peakTimeH = first?.timeH ?? nowH
    for (let i = 0; i < s.intensity.length; i++) {
      const val = s.intensity[i]!
      if (val > peakIntensity) {
        peakIntensity = val
        peakTimeH = s.timeH[i] ?? peakTimeH
      }
    }

    const overTimeH = s.doses.reduce(
      (maxT, d) => Math.max(maxT, d.timeH + d.course.overH),
      first ? first.timeH + first.course.overH : nowH,
    )

    let phase: EffectPhase = 'over'
    if (activeDose) {
      phase = getEffectPhase(nowH - activeDose.timeH, activeDose.course)
    } else if (latest && nowH < latest.timeH) {
      phase = 'upcoming'
    }

    return {
      drugId: s.drugId,
      name: s.name,
      zhName: s.zhName,
      hasExactDuration: s.hasExactDuration,
      doseCount: s.doses.length,
      currentIntensity,
      peakIntensity,
      peakTimeH,
      overTimeH,
      phase,
      phaseLabel: getLocalizedEffectPhaseLabel(phase, locale),
      latestRoute: activeDose?.route || latest?.route || 'oral',
    }
  })
}

function syncFromEngine(): void {
  const rev = engineRevision.value
  _runToken += 1
  effectSeries.value = runEffectSimulationSync()
  _lastRevision = rev
}

async function simulateEffects(force = false): Promise<void> {
  if (isEngineReady()) {
    const rev = engineRevision.value
    if (!force && rev === _lastRevision) return
    syncFromEngine()
    return
  }
  const rev = engineRevision.value
  if (!force && rev === _lastRevision) return
  const token = ++_runToken
  const next = await runEffectSimulation()
  if (token === _runToken) {
    effectSeries.value = next
    _lastRevision = engineRevision.value
  }
}

export function useEffectSimulation() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    effectScope(true).run(() => {
      watch(
        engineRevision,
        () => {
          if (isEngineReady()) {
            syncFromEngine()
          } else {
            void simulateEffects(true)
          }
        },
        { immediate: true, flush: 'sync' },
      )
    })
  }

  const { locale } = useLocale()
  const hasEffectDoses = computed(() => effectSeries.value.length > 0)
  const effectSummaries = computed(() => buildEffectSummaries(effectSeries.value, locale.value))

  return {
    effectSeries: readonly(effectSeries),
    effectSummaries,
    hasEffectDoses,
    simulateEffects,
  }
}
