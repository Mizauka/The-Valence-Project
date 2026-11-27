// ─── usePlan ──────────────────────────────────────────────────────
// Shared singleton store for medication plan templates (persisted in OPFS).

import { ref, computed, watch } from 'vue'
import {
  addDosesBatch,
  engineRevision,
  getDrugById,
  getWeightSync,
  loadPlansStorage,
  savePlansStorage,
} from '../services/engineStore'
import { doseToMg, generateUUID, type DoseInput, type Plan, type PlanDose } from '../engine'
import { useLocale } from '@valance-ui/vue'
import { getTvpMessages } from '../i18n'

export type { Plan, PlanDose }

const plans = ref<Plan[]>([])
const searchQuery = ref('')
const selectedPlanId = ref<string | null>(null)
const editingPlan = ref<Plan | null>(null)
const loading = ref(false)
let _loaded = false
let _watcherInstalled = false

const selectedPlan = computed(() =>
  plans.value.find(p => p.id === selectedPlanId.value) ?? null,
)

const filteredPlans = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return plans.value
  return plans.value.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.description.toLowerCase().includes(q) ||
    p.doses.some(d => d.drugName.toLowerCase().includes(q)),
  )
})

const groupedPlans = computed(() => {
  const uncategorized = getTvpMessages(useLocale().locale.value).history.uncategorized
  const map = new Map<string, Plan[]>()
  for (const plan of filteredPlans.value) {
    const date = (plan.updatedAt || plan.createdAt || '').slice(0, 10).replace(/-/g, '/') || uncategorized
    let bucket = map.get(date)
    if (!bucket) {
      bucket = []
      map.set(date, bucket)
    }
    bucket.push(plan)
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => ({ date, plans: items }))
})

async function load(): Promise<void> {
  loading.value = true
  try {
    plans.value = await loadPlansStorage()
    _loaded = true
  } finally {
    loading.value = false
  }
}

export function usePlan() {
  if (!_watcherInstalled) {
    _watcherInstalled = true
    watch(engineRevision, () => {
      load()
    }, { immediate: true })
  } else if (!_loaded) {
    load()
  }

  function setSearch(q: string): void {
    searchQuery.value = q
  }

  function selectPlan(id: string | null): void {
    selectedPlanId.value = id
  }

  function startNew(): void {
    selectedPlanId.value = null
    editingPlan.value = {
      id: generateUUID(),
      name: '',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      doses: [],
      reminder: {
        enabled: false,
        time: '09:00',
        intervalDays: 1,
      },
    }
  }

  function startEdit(plan?: Plan | null): void {
    if (!plan) {
      editingPlan.value = null
      return
    }
    selectedPlanId.value = plan.id
    editingPlan.value = {
      ...plan,
      doses: plan.doses.map(d => ({ ...d })),
      reminder: plan.reminder
        ? { ...plan.reminder }
        : { enabled: false, time: '09:00', intervalDays: 1 },
    }
  }

  function cancelEdit(): void {
    editingPlan.value = null
  }

  function addDoseToPlan(dose: PlanDose): void {
    if (!editingPlan.value) return
    editingPlan.value.doses.push({ ...dose })
  }

  function removeDoseFromPlan(index: number): void {
    if (!editingPlan.value) return
    editingPlan.value.doses.splice(index, 1)
  }

  async function savePlan(): Promise<Plan | null> {
    if (!editingPlan.value) return null
    const now = new Date().toISOString()
    const plan: Plan = {
      ...editingPlan.value,
      name: editingPlan.value.name.trim() || getTvpMessages().plans.unnamed,
      updatedAt: now,
      doses: editingPlan.value.doses.map(d => ({ ...d })),
      reminder: editingPlan.value.reminder
        ? {
            enabled: Boolean(editingPlan.value.reminder.enabled),
            time: editingPlan.value.reminder.time || '09:00',
            intervalDays: Math.max(1, Math.round(Number(editingPlan.value.reminder.intervalDays) || 1)),
          }
        : undefined,
    }

    const idx = plans.value.findIndex(p => p.id === plan.id)
    if (idx >= 0) {
      plans.value = plans.value.map((p, i) => (i === idx ? plan : p))
    } else {
      plans.value = [plan, ...plans.value]
    }
    await savePlansStorage(plans.value)
    selectedPlanId.value = plan.id
    editingPlan.value = null
    return plan
  }

  async function deletePlan(id: string): Promise<void> {
    plans.value = plans.value.filter(p => p.id !== id)
    if (selectedPlanId.value === id) selectedPlanId.value = null
    if (editingPlan.value?.id === id) editingPlan.value = null
    await savePlansStorage(plans.value)
  }

  async function applyPlan(planId: string, startTimeMs: number = Date.now()): Promise<number> {
    const plan = plans.value.find(p => p.id === planId)
    if (!plan || plan.doses.length === 0) return 0

    const startH = startTimeMs / 3_600_000
    const batch: DoseInput[] = []

    for (const dose of plan.doses) {
      if (dose.interval_h <= 0 || dose.duration_d <= 0 || dose.dose_amount <= 0) continue
      const drug = await getDrugById(dose.drug_id)
      const density = drug?.parameters.density_g_per_ml ?? 1.0
      const amountMg = doseToMg(dose.dose_amount, dose.dose_unit || 'mg', density, getWeightSync())
      const numDoses = Math.max(1, Math.floor((dose.duration_d * 24) / dose.interval_h))

      for (let i = 0; i < numDoses; i++) {
        batch.push({
          dose_id: generateUUID(),
          drug_id: dose.drug_id,
          dose_amount: amountMg,
          timestamp: startH + i * dose.interval_h,
          route_of_administration: dose.route,
          input_unit: dose.dose_unit,
        })
      }
    }

    if (batch.length > 0) {
      await addDosesBatch(batch)
    }
    return batch.length
  }

  return {
    plans,
    filteredPlans,
    searchQuery,
    selectedPlanId,
    selectedPlan,
    groupedPlans,
    editingPlan,
    loading,
    load,
    setSearch,
    selectPlan,
    startNew,
    startEdit,
    cancelEdit,
    addDoseToPlan,
    removeDoseFromPlan,
    savePlan,
    deletePlan,
    applyPlan,
  }
}
