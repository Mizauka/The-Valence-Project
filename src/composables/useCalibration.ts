// ─── useCalibration ───────────────────────────────────────────────
// Reactive singleton store for calibration model and lab results.

import { effectScope, ref, shallowRef, computed, watch } from 'vue'
import {
  isEngineReady,
  getCalibrationModel,
  getCalibrationModelSync,
  setCalibrationModel,
  addLabResult,
  removeLabResult,
  clearLabResults,
  getLabResults,
  getLabResultsSync,
  engineRevision,
} from '../services/engineStore'
import type { CalibrationModelType, LabResult } from '../engine'
import { useTvpI18n } from '../i18n'

export type { CalibrationModelType }

const model = ref<CalibrationModelType>('ratio')
const labResults = shallowRef<LabResult[]>([])
const loading = ref(false)
const searchQuery = ref('')
let _watcherInstalled = false

const filteredLabs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return labResults.value
  const allLabel = useTvpI18n().t.value.rightPanel.allGroups.toLowerCase()
  return labResults.value.filter(lab =>
    (lab.group_id || allLabel).toLowerCase().includes(q) ||
    String(lab.conc_value).includes(q) ||
    lab.unit.toLowerCase().includes(q),
  )
})

const labCount = computed(() => labResults.value.length)

async function load(): Promise<void> {
  if (isEngineReady()) {
    model.value = getCalibrationModelSync()
    labResults.value = getLabResultsSync()
    loading.value = false
    return
  }
  loading.value = true
  try {
    const [m, labs] = await Promise.all([
      getCalibrationModel(),
      getLabResults(),
    ])
    model.value = m
    labResults.value = labs
  } finally {
    loading.value = false
  }
}

export function useCalibration() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    effectScope(true).run(() => {
      watch(
        engineRevision,
        () => {
          if (isEngineReady()) {
            model.value = getCalibrationModelSync()
            labResults.value = getLabResultsSync()
          } else {
            void load()
          }
        },
        { immediate: true, flush: 'sync' },
      )
    })
  }

  function setSearch(q: string): void {
    searchQuery.value = q
  }

  async function setModel(m: CalibrationModelType): Promise<void> {
    if (model.value === m) return
    model.value = m
    await setCalibrationModel(m)
  }

  async function addLab(lab: LabResult): Promise<void> {
    await addLabResult(lab)
  }

  async function removeLabById(id: string): Promise<void> {
    await removeLabResult(id)
  }

  async function clearLabs(): Promise<void> {
    await clearLabResults()
  }

  return {
    model,
    labResults,
    filteredLabs,
    searchQuery,
    loading,
    labCount,
    load,
    setSearch,
    setModel,
    addLab,
    removeLabById,
    clearLabs,
  }
}
