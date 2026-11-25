// ─── useDrugLibrary ───────────────────────────────────────────────
// Reactive singleton store for drug catalog, synced via engineRevision.

import { ref, shallowRef, computed, watch } from 'vue'
import {
  isEngineReady,
  getAllDrugsWithSource,
  getAllDrugsSync,
  addDrug,
  deleteDrug,
  engineRevision,
} from '../services/engineStore'
import type { DrugRecord, DrugSource, RawDrugRecord } from '../engine'

export interface DrugCategory {
  source: DrugSource
  label: string
  drugs: DrugRecord[]
}

const allDrugs = shallowRef<DrugRecord[]>([])
const loading = ref(false)
const searchQuery = ref('')
const activeSource = ref<'all' | DrugSource>('all')
const selectedDrugId = ref<string | null>(null)
let _watcherInstalled = false

const filteredDrugs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allDrugs.value.filter(d => {
    if (activeSource.value !== 'all' && d.source !== activeSource.value) return false
    if (!q) return true
    return (
      d.name.toLowerCase().includes(q) ||
      d.drug_id.toLowerCase().includes(q) ||
      (d.group_id && d.group_id.toLowerCase().includes(q))
    )
  })
})

const categories = computed<DrugCategory[]>(() => {
  const list = filteredDrugs.value
  const hrt = list.filter(d => d.source === 'hrt')
  const custom = list.filter(d => d.source === 'custom')
  const journal = list.filter(d => d.source === 'journal')
  const result: DrugCategory[] = []
  if (hrt.length) result.push({ source: 'hrt', label: 'HRT', drugs: hrt })
  if (custom.length) result.push({ source: 'custom', label: '自定义', drugs: custom })
  if (journal.length) result.push({ source: 'journal', label: 'Journal', drugs: journal })
  return result
})

const selectedDrug = computed(() =>
  allDrugs.value.find(d => d.drug_id === selectedDrugId.value) ?? null,
)

async function load(): Promise<void> {
  if (isEngineReady()) {
    allDrugs.value = getAllDrugsSync()
    loading.value = false
    return
  }
  loading.value = true
  try {
    allDrugs.value = await getAllDrugsWithSource()
  } finally {
    loading.value = false
  }
}

export function useDrugLibrary() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    watch(
      engineRevision,
      () => {
        if (isEngineReady()) {
          allDrugs.value = getAllDrugsSync()
        } else {
          void load()
        }
      },
      { immediate: true, flush: 'sync' },
    )
  }

  function setSearch(q: string): void {
    searchQuery.value = q
  }

  function setSource(src: 'all' | DrugSource): void {
    activeSource.value = src
  }

  function selectDrug(id: string | null): void {
    selectedDrugId.value = id
  }

  function getSelectedDrug(): DrugRecord | null {
    return selectedDrug.value
  }

  async function createDrug(data: RawDrugRecord): Promise<DrugRecord> {
    const rec = await addDrug(data)
    selectedDrugId.value = rec.drug_id
    return rec
  }

  async function removeDrug(id: string): Promise<void> {
    await deleteDrug(id)
    if (selectedDrugId.value === id) selectedDrugId.value = null
  }

  return {
    allDrugs,
    filteredDrugs,
    categories,
    loading,
    searchQuery,
    activeSource,
    selectedDrugId,
    selectedDrug,
    load,
    setSearch,
    setSource,
    selectDrug,
    getSelectedDrug,
    createDrug,
    removeDrug,
  }
}
