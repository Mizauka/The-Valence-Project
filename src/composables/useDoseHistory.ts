// ─── useDoseHistory ───────────────────────────────────────────────
// Reactive singleton store for dose records, synced automatically via engineRevision.

import { effectScope, ref, shallowRef, computed, watch } from 'vue'
import {
  isEngineReady,
  getAllDoses,
  getAllDosesSync,
  addDose,
  updateDose,
  removeDose,
  engineRevision,
} from '../services/engineStore'
import { formatDoseAmount, formatRouteLabel, type DisplayDose, type DoseInput } from '../engine'
import { formatDateGroup, formatTimeHM } from './useDateTime'

export interface DoseGroup {
  date: string
  timestamp: number
  doses: DisplayDose[]
}

const doses = shallowRef<DisplayDose[]>([])
const loading = ref(false)
const searchQuery = ref('')
const selectedDoseId = ref<string | null>(null)
let _watcherInstalled = false

function buildGroups(list: DisplayDose[]): DoseGroup[] {
  const map = new Map<string, DisplayDose[]>()
  for (const d of list) {
    const date = formatDateGroup(d.timestamp)
    let bucket = map.get(date)
    if (!bucket) {
      bucket = []
      map.set(date, bucket)
    }
    bucket.push(d)
  }

  return Array.from(map.entries())
    .map(([date, doseList]) => {
      const sorted = [...doseList].sort((a, b) => b.timestamp - a.timestamp)
      return {
        date,
        timestamp: sorted[0]?.timestamp ?? 0,
        doses: sorted,
      }
    })
    .sort((a, b) => b.timestamp - a.timestamp)
}

const filteredDoses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return doses.value
  return doses.value.filter(d =>
    d.drugName.toLowerCase().includes(q) ||
    d.drug_id.toLowerCase().includes(q) ||
    formatRouteLabel(d.route_of_administration).toLowerCase().includes(q) ||
    d.route_of_administration.toLowerCase().includes(q),
  )
})

const groups = computed(() => buildGroups(filteredDoses.value))

const selectedDose = computed(() =>
  doses.value.find(d => d.dose_id === selectedDoseId.value) ?? null,
)

async function load(): Promise<void> {
  if (isEngineReady()) {
    doses.value = getAllDosesSync()
    loading.value = false
    return
  }
  loading.value = true
  try {
    doses.value = await getAllDoses()
  } finally {
    loading.value = false
  }
}

export function useDoseHistory() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    effectScope(true).run(() => {
      watch(
        engineRevision,
        () => {
          if (isEngineReady()) {
            doses.value = getAllDosesSync()
          } else {
            void load()
          }
        },
        { immediate: true, flush: 'sync' },
      )
    })
  }

  function selectDose(id: string | null): void {
    selectedDoseId.value = id
  }

  function setSearch(q: string): void {
    searchQuery.value = q
  }

  async function createDose(data: DoseInput): Promise<void> {
    await addDose(data)
  }

  async function editDose(data: DoseInput & { dose_id: string }): Promise<void> {
    await updateDose(data)
  }

  async function deleteDose(id: string): Promise<void> {
    await removeDose(id)
    if (selectedDoseId.value === id) selectedDoseId.value = null
  }

  function doseDescription(d: DisplayDose): string {
    const timeStr = formatTimeHM(d.timestamp)
    const amtStr = formatDoseAmount(d.display_amount)
    const routeStr = formatRouteLabel(d.route_of_administration)
    return `${timeStr} · ${amtStr} ${d.display_unit} · ${routeStr}`
  }

  return {
    doses,
    filteredDoses,
    groups,
    loading,
    searchQuery,
    selectedDoseId,
    selectedDose,
    load,
    setSearch,
    selectDose,
    createDose,
    editDose,
    deleteDose,
    doseDescription,
  }
}
