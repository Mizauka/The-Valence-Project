// ─── useDrugLibrary ───────────────────────────────────────────────
// Reactive singleton store for drug catalog, synced via engineRevision.

import { effectScope, ref, shallowRef, computed, watch } from 'vue'
import {
  isEngineReady,
  getAllDrugsWithSource,
  getAllDrugsSync,
  addDrug,
  deleteDrug,
  engineRevision,
} from '../services/engineStore'
import type { DrugRecord, DrugSource, RawDrugRecord } from '../engine'
import { getTvpMessages } from '../i18n'
import { useLocale } from '@valance-ui/vue'
import { useAppPreferences } from './useAppPreferences'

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

const searchIndexCache = new WeakMap<DrugRecord, string>()

function getSearchBlob(d: DrugRecord): string {
  let blob = searchIndexCache.get(d)
  if (blob === undefined) {
    blob = [
      d.name,
      d.zh_name || '',
      d.drug_id,
      d.group_id || '',
      d.category || '',
      d.tags ? d.tags.join('\0') : '',
      d.aliases ? d.aliases.join('\0') : '',
    ]
      .join('\0')
      .toLowerCase()
    searchIndexCache.set(d, blob)
  }
  return blob
}

/** Fast WeakMap-cached substring match across English/Chinese names, aliases, IDs, groups & categories. */
export function matchesDrugQuery(drug: DrugRecord, queryLower: string): boolean {
  if (!queryLower) return true
  return getSearchBlob(drug).includes(queryLower)
}

const { showJournalDrugs } = useAppPreferences()

watch(showJournalDrugs, (enabled) => {
  if (!enabled && activeSource.value === 'journal') {
    activeSource.value = 'all'
  }
})

const filteredDrugs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const allowJournal = showJournalDrugs.value
  return allDrugs.value.filter(d => {
    if (!allowJournal && d.source === 'journal') return false
    if (activeSource.value !== 'all' && d.source !== activeSource.value) return false
    return matchesDrugQuery(d, q)
  })
})

const categories = computed<DrugCategory[]>(() => {
  const msg = getTvpMessages(useLocale().locale.value)
  const list = filteredDrugs.value
  const hrt = list.filter(d => d.source === 'hrt')
  const custom = list.filter(d => d.source === 'custom')
  const journal = list.filter(d => d.source === 'journal')
  const result: DrugCategory[] = []
  if (hrt.length) result.push({ source: 'hrt', label: msg.drugSources.hrt, drugs: hrt })
  if (custom.length) result.push({ source: 'custom', label: msg.drugSources.custom, drugs: custom })
  if (journal.length) result.push({ source: 'journal', label: msg.drugSources.journal, drugs: journal })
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
    effectScope(true).run(() => {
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
    })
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
