<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlDateTimePicker, VlIcon, VlSelect } from '@valance-ui/vue'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import {
  fromLocalDateTimeInputToHours,
  toLocalDateTimeInput,
} from '../../composables/useDateTime'
import { doseToMg, type DoseExtras } from '../../engine'
import { getWeightSync } from '../../services/engineStore'
import { getLocalizedRouteLabel, resolveDisplayDrugName, useTvpI18n } from '../../i18n'
import DoseRouteExtrasFields from './DoseRouteExtrasFields.vue'

withDefaults(
  defineProps<{
    inSheet?: boolean
  }>(),
  {
    inSheet: false,
  },
)

const { doses, editDose, deleteDose } = useDoseHistory()
const { allDrugs } = useDrugLibrary()
const { editingDoseId, closeMobileSubView } = useWorkbench()
const toast = useToast()
const { t, locale } = useTvpI18n()

const activeDose = computed(() =>
  editingDoseId.value ? doses.value.find(d => d.dose_id === editingDoseId.value) ?? null : null,
)
const activeDrug = computed(() =>
  activeDose.value ? allDrugs.value.find(d => d.drug_id === activeDose.value!.drug_id) ?? null : null,
)

const editAmount = ref('')
const editRoute = ref('oral')
const editExtras = ref<DoseExtras>({})
const editDateTime = ref('')
const confirmDelete = ref(false)

watch(
  activeDose,
  (d) => {
    confirmDelete.value = false
    if (!d) return
    editAmount.value = String(Number(d.display_amount.toFixed(4)))
    editRoute.value = d.route_of_administration || 'oral'
    editExtras.value = d.extras ? { ...d.extras } : {}
    editDateTime.value = toLocalDateTimeInput(d.timestamp * 1000)
  },
  { immediate: true },
)

const availableRoutes = computed(() => {
  if (!activeDrug.value) {
    return [{ route: editRoute.value || 'oral', unit: activeDose.value?.display_unit || 'mg' }]
  }
  return activeDrug.value.routes
})

const activeUnit = computed(() => {
  const matched = availableRoutes.value.find(r => r.route === editRoute.value)
  return matched?.unit || activeDose.value?.display_unit || 'mg'
})

const isPatchRemoveRoute = computed(() => editRoute.value.toLowerCase() === 'patchremove')

const canSave = computed(() => {
  const th = fromLocalDateTimeInputToHours(editDateTime.value)
  if (!activeDose.value || !Number.isFinite(th)) return false
  if (isPatchRemoveRoute.value) return true
  const amt = parseFloat(editAmount.value)
  if (Number.isFinite(amt) && amt > 0) return true
  const rLow = editRoute.value.toLowerCase()
  return (rLow === 'patchapply' || rLow === 'pellet') && (editExtras.value.release_rate_ug_day ?? 0) > 0
})

async function handleSave() {
  if (!canSave.value || !activeDose.value) return
  const density = activeDrug.value?.parameters.density_g_per_ml ?? 1.0
  const rawAmt = parseFloat(editAmount.value)
  const amt = isPatchRemoveRoute.value || !Number.isFinite(rawAmt) ? 0 : rawAmt
  const amountMg = isPatchRemoveRoute.value ? 0 : doseToMg(amt, activeUnit.value, density, getWeightSync())
  const timeH = fromLocalDateTimeInputToHours(editDateTime.value)
  const hasExtras = Object.keys(editExtras.value).length > 0
  await editDose({
    dose_id: activeDose.value.dose_id,
    drug_id: activeDose.value.drug_id,
    dose_amount: amountMg,
    timestamp: timeH,
    route_of_administration: editRoute.value,
    input_unit: activeUnit.value,
    ...(hasExtras ? { extras: { ...editExtras.value } } : {}),
  })
  toast.success(t.value.doseEdit.updatedToast)
  closeMobileSubView()
}

async function handleDelete() {
  if (!activeDose.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  await deleteDose(activeDose.value.dose_id)
  editingDoseId.value = null
  toast.success(t.value.doseEdit.deletedToast)
  closeMobileSubView()
}
</script>

<template>
  <div v-if="activeDose" class="edit-dose-view" :class="{ 'in-sheet': inSheet }">
    <div class="edit-card shape-rect">
      <div class="edit-head shape-rect">
        <span class="edit-bar shape-rect" />
        <div class="edit-titles">
          <strong class="edit-name">{{ resolveDisplayDrugName(activeDose.drug_id, activeDose.drugName, allDrugs, locale) }}</strong>
          <small class="edit-id">{{ activeDose.drug_id }}</small>
        </div>
      </div>

      <div class="edit-body">
        <div class="grid-2">
          <div v-if="!isPatchRemoveRoute" class="flat-field">
            <label class="flat-label">{{ t.doseEdit.amountLabel(activeUnit) }}</label>
            <div class="flat-input-box">
              <input
                type="number"
                step="any"
                min="0"
                class="flat-input"
                :value="editAmount"
                @input="editAmount = ($event.target as HTMLInputElement).value"
              />
            </div>
          </div>

          <div class="flat-field" :style="isPatchRemoveRoute ? 'grid-column: span 2' : ''">
            <label class="flat-label">{{ t.doseEdit.routeLabel }}</label>
            <VlSelect
              v-model="editRoute"
              :options="availableRoutes.map((r) => ({ value: r.route, label: getLocalizedRouteLabel(r.route, locale) }))"
            />
          </div>
        </div>

        <DoseRouteExtrasFields
          v-model="editExtras"
          :drug="activeDrug"
          :route="editRoute"
          :unit="activeUnit"
        />

        <div class="flat-field">
          <label class="flat-label">{{ t.doseEdit.timeLabel }}</label>
          <VlDateTimePicker v-model="editDateTime" />
        </div>

        <div class="edit-actions">
          <button type="button" class="flat-btn danger" style="flex: 1" @click="handleDelete">
            <VlIcon name="trash" :size="14" />
            <span>{{ confirmDelete ? t.doseEdit.confirmDelete : t.doseEdit.deleteBtn }}</span>
          </button>
          <button
            type="button"
            class="flat-btn primary"
            style="flex: 1.5"
            :disabled="!canSave"
            @click="handleSave"
          >
            <VlIcon name="check" :size="14" />
            <span>{{ t.doseEdit.saveBtn }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.edit-dose-view {
  padding: 12px;
}

.edit-dose-view.in-sheet {
  padding: 0;
}

.edit-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
}

.edit-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  background-color: var(--bg-activity);
}

.edit-bar {
  width: 4px;
  height: 30px;
  background-color: var(--accent-primary);
}

.edit-titles {
  display: flex;
  flex-direction: column;
}

.edit-name {
  font-size: var(--ui-font-lg);
  font-weight: 800;
  color: var(--text-primary);
}

.edit-id {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-family: 'Cascadia Code', 'JetBrains Mono', monospace;
}

.edit-body {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.edit-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
</style>
