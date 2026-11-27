<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlButton, VlDateTimePicker, VlEmptyState, VlIcon, VlInput, VlScrollArea, VlSegmentedControl, VlSelect, VlTabs, type SegmentOption, type TabOption } from '@valance-ui/vue'
import { useWorkbench } from '../../composables/useWorkbench'
import { useCalibration, type CalibrationModelType } from '../../composables/useCalibration'
import { useCalibrationForm, LAB_UNITS, type LabGroupOption } from '../../composables/useCalibrationForm'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useSimulation } from '../../composables/useSimulation'
import {
  evaluateHrtTargetZone,
  useAppPreferences,
  type HrtTargetMode,
} from '../../composables/useAppPreferences'
import { useToast } from '../../composables/useToast'
import {
  fromLocalDateTimeInputToHours,
  toLocalDateTimeInput,
  formatEpochHours,
} from '../../composables/useDateTime'
import { convertConcentration, doseToMg, type DoseExtras, type LabResult } from '../../engine'
import { getWeightSync } from '../../services/engineStore'
import { getLocalizedRouteLabel, resolveDisplayDrugName, useTvpI18n } from '../../i18n'
import DoseRouteExtrasFields from '../workspace/DoseRouteExtrasFields.vue'

const { t, locale } = useTvpI18n()

const props = withDefaults(
  defineProps<{
    hideHeader?: boolean
    calibrationOnly?: boolean
  }>(),
  {
    hideHeader: false,
    calibrationOnly: false,
  },
)

const { rightTab, setRightTab, editingDoseId, openLabSheet } = useWorkbench()
const { model, filteredLabs, setModel, removeLabById, clearLabs } = useCalibration()
const calForm = useCalibrationForm()
const { doses, editDose, deleteDose } = useDoseHistory()
const { allDrugs } = useDrugLibrary()
const sim = useSimulation()
const {
  hrtTarget,
  activeHrtTarget,
  setHrtTargetMode,
  updateHrtTargetBands,
  resetHrtTargetBands,
} = useAppPreferences()
const toast = useToast()

const isEn = computed(() => locale.value === 'en')
const labGroupSearch = ref('')

const filteredDesktopGroups = computed(() => {
  const q = labGroupSearch.value.trim().toLowerCase()
  const list = calForm.groupOptions.value
  if (!q) return list.slice(0, 30)
  return list
    .filter(g => g.id.toLowerCase().includes(q) || g.label.toLowerCase().includes(q) || g.sub.toLowerCase().includes(q))
    .slice(0, 40)
})

function pickDesktopGroup(opt: LabGroupOption | null) {
  if (!opt) {
    calForm.groupId.value = ''
    return
  }
  calForm.groupId.value = opt.id
  if (LAB_UNITS.includes(opt.defaultUnit as (typeof LAB_UNITS)[number])) {
    calForm.unit.value = opt.defaultUnit
  }
}

const hrtModeOptions = computed<SegmentOption<HrtTargetMode>[]>(() => [
  { value: 'none', label: isEn.value ? 'None' : '无目标' },
  { value: 'feminizing', label: isEn.value ? 'Feminizing' : '女性化' },
  { value: 'masculinizing', label: isEn.value ? 'Masculinizing' : '男性化' },
])

const activeHrtStatus = computed(() => {
  const target = activeHrtTarget.value
  if (!target) return null
  const summary = sim.summaries.value.find(
    s => s.groupId === target.groupId || s.name === target.groupId,
  )
  if (!summary) return null
  const rawVal = summary.calibratedCurrent ?? summary.current
  const inTargetUnit = convertConcentration(rawVal, summary.unit, target.unit)
  const zone = evaluateHrtTargetZone(inTargetUnit, target.bands)
  const zoneLabels: Record<typeof zone, { zh: string; en: string; color: string }> = {
    below: { zh: '低于低区间', en: 'Below Low', color: '#64748B' },
    low: { zh: '低区间', en: 'Low Range', color: '#0EA5E9' },
    mid: { zh: '中区间 (目标)', en: 'Mid Range', color: '#16A34A' },
    high: { zh: '高区间', en: 'High Range', color: '#D97706' },
    above: { zh: '高于高区间', en: 'Above High', color: '#DC2626' },
  }
  const meta = zoneLabels[zone]
  return {
    valueText: `${inTargetUnit.toFixed(1)} ${target.unit}`,
    label: isEn.value ? meta.en : meta.zh,
    color: meta.color,
  }
})

function onBandInput(
  field: 'lowMin' | 'lowMax' | 'midMin' | 'midMax' | 'highMin' | 'highMax',
  raw: string,
) {
  const mode = hrtTarget.value.mode
  if (mode === 'none') return
  const v = parseFloat(raw)
  if (!Number.isFinite(v) || v < 0) return
  updateHrtTargetBands(mode, { [field]: v })
}

const modelOptions = computed<SegmentOption<CalibrationModelType>[]>(() => [
  { value: 'ratio', label: t.value.rightPanel.models.ratio },
  { value: 'ou-kalman', label: t.value.rightPanel.models.ouKalman },
])

const rightTabs = computed<TabOption<'calibration' | 'inspector'>[]>(() => [
  { value: 'calibration', label: t.value.rightPanel.tabs.calibration, icon: 'biotech' },
  { value: 'inspector', label: t.value.rightPanel.tabs.inspector, icon: 'sliders' },
])

const rightTabSlide = computed(() =>
  rightTab.value === 'inspector' ? 'vl-slide-h-next' : 'vl-slide-h-prev',
)

// ─── Calibration Form State (Desktop / Tablet Inline) ─────────────
const showLabForm = ref(false)

function openNewLabForm() {
  if (props.calibrationOnly) {
    openLabSheet(null)
    return
  }
  calForm.reset()
  showLabForm.value = true
}

function openEditLab(lab: LabResult) {
  if (props.calibrationOnly) {
    openLabSheet(lab)
    return
  }
  calForm.loadForEdit(lab)
  showLabForm.value = true
}

async function handleSaveLab() {
  const isEdit = Boolean(calForm.editingId.value)
  const ok = await calForm.save()
  if (ok) {
    showLabForm.value = false
    toast.success(isEdit ? t.value.rightPanel.toasts.labUpdated : t.value.rightPanel.toasts.labAdded)
  }
}

async function handleRemoveLab(id: string) {
  await removeLabById(id)
  toast.success(t.value.rightPanel.toasts.labDeleted)
}

async function handleClearLabs() {
  await clearLabs()
  toast.success(t.value.rightPanel.toasts.labsCleared)
}

// ─── Dose Record Inspector State ──────────────────────────────────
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

const canSaveDose = computed(() => {
  const th = fromLocalDateTimeInputToHours(editDateTime.value)
  if (!activeDose.value || !Number.isFinite(th)) return false
  if (isPatchRemoveRoute.value) return true
  const amt = parseFloat(editAmount.value)
  if (Number.isFinite(amt) && amt > 0) return true
  const rLow = editRoute.value.toLowerCase()
  return (rLow === 'patchapply' || rLow === 'pellet') && (editExtras.value.release_rate_ug_day ?? 0) > 0
})

async function handleSaveDose() {
  if (!canSaveDose.value || !activeDose.value) return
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
  toast.success(t.value.rightPanel.toasts.doseUpdated)
}

async function handleDeleteDose() {
  if (!activeDose.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  await deleteDose(activeDose.value.dose_id)
  editingDoseId.value = null
  confirmDelete.value = false
  toast.success(t.value.rightPanel.toasts.doseDeleted)
}
</script>

<template>
  <aside class="right-panel shape-rect" :aria-label="t.nav.aria.rightPanel">
    <!-- Secondary Sidebar Header Tabs (Desktop) -->
    <VlTabs
      v-if="!hideHeader"
      :model-value="rightTab"
      :items="rightTabs"
      tone="secondary"
      :aria-label="t.rightPanel.modeSwitchAria"
      @update:model-value="(val) => setRightTab(val as 'calibration' | 'inspector')"
    >
      <template #extra>
        <button
          v-if="rightTab === 'calibration'"
          type="button"
          class="head-pill shape-pill"
          @click="showLabForm ? (showLabForm = false) : openNewLabForm()"
        >
          <VlIcon :name="showLabForm ? 'close' : 'plus'" :size="11" />
          <span>{{ showLabForm ? t.rightPanel.collapseBtn : t.rightPanel.addBtn }}</span>
        </button>
      </template>
    </VlTabs>

    <VlScrollArea class="panel-scroll">
      <div class="panel-body" style="position: relative; overflow: hidden">
        <Transition :name="rightTabSlide">
          <!-- TAB 1: Calibration & Lab Results -->
          <div v-if="calibrationOnly || rightTab === 'calibration'" key="tab-cal" class="tab-pane-stack">
            <section class="cal-section">
              <div class="sec-head">
                <span class="sec-title">{{ t.rightPanel.posteriorModel }}</span>
              </div>
              <VlSegmentedControl
                :model-value="model"
                :options="modelOptions"
                size="md"
                surface="activity"
                full-width
                :aria-label="t.rightPanel.modelAria"
                @update:model-value="setModel"
              />
              <Transition name="panel-fade" mode="out-in">
                <p :key="model" class="sec-desc">
                  {{ model === 'ou-kalman' ? t.rightPanel.modelDesc.ouKalman : t.rightPanel.modelDesc.ratio }}
                </p>
              </Transition>
            </section>

            <!-- HRT Target Expectation Section (Feminizing / Masculinizing / None + Low / Mid / High editable bands) -->
            <section class="cal-section hrt-target-section shape-rect">
              <div class="sec-head">
                <span class="sec-title">{{ isEn ? 'HRT Target' : 'HRT 期望目标' }}</span>
                <VlButton
                  v-if="activeHrtTarget"
                  size="xs"
                  variant="ghost"
                  @click="resetHrtTargetBands(activeHrtTarget.mode)"
                >
                  {{ isEn ? 'Reset' : '恢复预设' }}
                </VlButton>
              </div>

              <VlSegmentedControl
                :model-value="hrtTarget.mode"
                :options="hrtModeOptions"
                size="md"
                surface="activity"
                full-width
                :aria-label="isEn ? 'HRT target expectation' : 'HRT 期望目标'"
                @update:model-value="(val) => setHrtTargetMode(val as HrtTargetMode)"
              />

              <template v-if="activeHrtTarget">
                <div v-if="activeHrtStatus" class="hrt-status-row shape-rect">
                  <span class="hrt-hormone-tag">
                    {{ activeHrtTarget.groupId }}
                  </span>
                  <span class="hrt-zone-pill shape-pill" :style="{ color: activeHrtStatus.color }">
                    {{ activeHrtStatus.valueText }} · {{ activeHrtStatus.label }}
                  </span>
                </div>

                <div class="hrt-bands-grid">
                  <div class="hrt-band-row" data-band="low">
                    <span class="band-label">{{ isEn ? 'Low' : '低' }}</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.lowMin"
                      @change="onBandInput('lowMin', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-sep">–</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.lowMax"
                      @change="onBandInput('lowMax', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-unit">{{ activeHrtTarget.unit }}</span>
                  </div>

                  <div class="hrt-band-row" data-band="mid">
                    <span class="band-label">{{ isEn ? 'Mid' : '中' }}</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.midMin"
                      @change="onBandInput('midMin', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-sep">–</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.midMax"
                      @change="onBandInput('midMax', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-unit">{{ activeHrtTarget.unit }}</span>
                  </div>

                  <div class="hrt-band-row" data-band="high">
                    <span class="band-label">{{ isEn ? 'High' : '高' }}</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.highMin"
                      @change="onBandInput('highMin', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-sep">–</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      class="band-input shape-rect"
                      :value="activeHrtTarget.bands.highMax"
                      @change="onBandInput('highMax', ($event.target as HTMLInputElement).value)"
                    />
                    <span class="band-unit">{{ activeHrtTarget.unit }}</span>
                  </div>
                </div>
              </template>
            </section>

          <!-- Collapsible Inline Lab Entry Form -->
          <div class="form-collapse" :class="{ open: showLabForm }">
            <div class="form-collapse-inner">
              <div class="inline-form shape-rect">
                <div class="form-head">
                  <span class="form-title">{{ calForm.editingId.value ? t.rightPanel.labFormTitleEdit : t.rightPanel.labFormTitleAdd }}</span>
                </div>

                <div class="flat-field">
                  <label class="flat-label">{{ t.rightPanel.labTimeLabel }}</label>
                  <VlDateTimePicker v-model="calForm.dateTime.value" />
                </div>

                <div class="grid-2">
                  <div class="flat-field">
                    <label class="flat-label">{{ t.rightPanel.concLabel }}</label>
                    <div class="flat-input-box">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        :placeholder="t.rightPanel.concPlaceholder"
                        class="flat-input"
                        :value="calForm.concValue.value"
                        @input="calForm.concValue.value = ($event.target as HTMLInputElement).value"
                      />
                    </div>
                  </div>

                  <div class="flat-field">
                    <label class="flat-label">{{ t.rightPanel.unitLabel }}</label>
                    <VlSelect
                      :model-value="calForm.unit.value"
                      :options="LAB_UNITS.map((u) => ({ value: u, label: u }))"
                      @update:model-value="(val) => (calForm.unit.value = String(val))"
                    />
                  </div>
                </div>

                <!-- Desktop Searchable Substance Group List (matching DoseFormView style) -->
                <div class="flat-field">
                  <label class="flat-label">{{ t.rightPanel.groupLabel }}</label>
                  <VlInput
                    v-model="labGroupSearch"
                    shape="pill"
                    prefix-icon="search"
                    clearable
                    :placeholder="isEn ? 'Search group...' : '搜索物质分组...'"
                  />
                  <div class="desktop-group-list shape-rect">
                    <button
                      type="button"
                      class="dg-row shape-rect"
                      :class="{ active: !calForm.groupId.value }"
                      @click="pickDesktopGroup(null)"
                    >
                      <span class="dg-bar shape-rect" />
                      <span class="dg-name">{{ t.rightPanel.allGroups }}</span>
                    </button>
                    <button
                      v-for="opt in filteredDesktopGroups"
                      :key="opt.id"
                      type="button"
                      class="dg-row shape-rect"
                      :class="{ active: calForm.groupId.value.toLowerCase() === opt.id.toLowerCase() }"
                      @click="pickDesktopGroup(opt)"
                    >
                      <span class="dg-bar shape-rect" />
                      <span class="dg-name">{{ opt.label }}</span>
                      <span class="dg-sub">{{ opt.sub }}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  class="flat-btn primary"
                  style="width: 100%"
                  :disabled="!calForm.canSave.value"
                  @click="handleSaveLab"
                >
                  <VlIcon name="check" :size="13" />
                  <span>{{ calForm.editingId.value ? t.rightPanel.updateLabBtn : t.rightPanel.saveLabBtn }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Lab Results List -->
          <section class="cal-section">
            <div class="sec-head">
              <span class="sec-title">{{ t.rightPanel.labRecordsCount(filteredLabs.length) }}</span>
              <button
                v-if="filteredLabs.length"
                type="button"
                class="text-link danger"
                @click="handleClearLabs"
              >
                {{ t.rightPanel.clearLabsBtn }}
              </button>
            </div>

            <div v-if="!filteredLabs.length" class="empty-note">
              {{ t.rightPanel.labsEmptyHint }}
            </div>

            <div v-else class="lab-list">
              <div
                v-for="lab in filteredLabs"
                :key="lab.id"
                class="lab-row shape-rect"
                @click="openEditLab(lab)"
              >
                <span class="lab-bar shape-rect" />
                <div class="lab-main">
                  <div class="lab-top">
                    <strong class="lab-val">{{ lab.conc_value }} {{ lab.unit }}</strong>
                    <span class="lab-group shape-pill">{{ lab.group_id || t.rightPanel.allGroups }}</span>
                  </div>
                  <div class="lab-time">{{ formatEpochHours(lab.time_h) }}</div>
                </div>
                <button
                  type="button"
                  class="lab-del"
                  :title="t.rightPanel.deleteRecordTitle"
                  @click.stop="handleRemoveLab(lab.id)"
                >
                  <VlIcon name="trash" :size="12" />
                </button>
              </div>
            </div>
          </section>
          </div>

          <!-- TAB 2: Selected Dose Record Inspector -->
          <div v-else key="tab-insp" class="tab-pane-stack">
            <VlEmptyState
              v-if="!activeDose"
              compact
              shape="clover-4"
              :morph-shapes="['clover-4', 'cookie-7', 'flower']"
              icon="sliders"
              :title="t.rightPanel.unselectedDoseTitle"
              :description="t.rightPanel.unselectedDoseDesc"
            />

            <div v-else class="inspector-form">
            <div class="insp-header shape-rect">
              <span class="insp-accent shape-rect" />
              <div class="insp-titles">
                <strong class="insp-name">{{ resolveDisplayDrugName(activeDose.drug_id, activeDose.drugName, allDrugs, locale) }}</strong>
                <small class="insp-id">{{ activeDose.drug_id }}</small>
              </div>
            </div>

            <div class="grid-2">
              <div v-if="!isPatchRemoveRoute" class="flat-field">
                <label class="flat-label">{{ t.rightPanel.doseAmountLabel(activeUnit) }}</label>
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
                <label class="flat-label">{{ t.rightPanel.routeLabel }}</label>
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
              <label class="flat-label">{{ t.rightPanel.doseTimeLabel }}</label>
              <VlDateTimePicker v-model="editDateTime" />
            </div>

            <div class="insp-actions">
              <button
                type="button"
                class="flat-btn primary"
                style="flex: 1.4"
                :disabled="!canSaveDose"
                @click="handleSaveDose"
              >
                <VlIcon name="check" :size="13" />
                <span>{{ t.rightPanel.saveChangesBtn }}</span>
              </button>
              <button
                type="button"
                class="flat-btn danger"
                style="flex: 1"
                @click="handleDeleteDose"
              >
                <VlIcon name="trash" :size="13" />
                <span>{{ confirmDelete ? t.rightPanel.confirmDeleteBtn : t.rightPanel.deleteBtn }}</span>
              </button>
            </div>
          </div>
          </div>
        </Transition>
      </div>
    </VlScrollArea>
  </aside>
</template>

<style scoped>
.right-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  overflow: hidden;
  min-width: 0;
  user-select: none;
}

.panel-header {
  height: 40px;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--pane-pad);
  gap: 8px;
  border-bottom: 1px solid var(--divider-hairline);
}

.panel-header.compact {
  height: 38px;
  min-height: 38px;
}

.header-tabs {
  display: flex;
  align-items: stretch;
  height: 100%;
  gap: 14px;
}

.header-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 100%;
  font-size: var(--ui-font-md);
  font-weight: 700;
  color: var(--text-muted);
  white-space: nowrap;
  transition: color 0.18s var(--ease-standard);
}

.header-tab.active {
  color: var(--text-primary);
  font-weight: 800;
}

.header-tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background-color: var(--accent-secondary);
}

.head-pill {
  height: 24px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-font-xs);
  font-weight: 800;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  transition: background-color 0.18s var(--ease-nonlinear), color 0.18s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .head-pill:hover {
    background-color: var(--accent-secondary);
    color: var(--accent-secondary-ink);
  }
}

.panel-scroll {
  flex: 1;
  min-height: 0;
}

.panel-body {
  padding: var(--pane-pad) var(--pane-pad) var(--list-bottom-pad, var(--pane-pad)) var(--pane-pad);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tab-pane-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cal-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sec-title {
  font-size: var(--ui-font-sm);
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--text-primary);
}

.sec-desc {
  margin: 0;
  font-size: var(--ui-font-xs);
  line-height: 1.6;
  color: var(--text-muted);
}

.text-link {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  color: var(--accent-danger-text);
}

.form-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.32s var(--ease-nonlinear), opacity 0.22s var(--ease-nonlinear);
}

.form-collapse.open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.form-collapse-inner {
  min-height: 0;
  overflow: hidden;
}

.inline-form {
  padding: 10px;
  background-color: var(--bg-activity);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-title {
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--accent-secondary-text);
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.empty-note {
  font-size: var(--ui-font-sm);
  line-height: 1.65;
  color: var(--text-muted);
}

.lab-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lab-row {
  position: relative;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 11px;
  background-color: var(--bg-elevated);
  cursor: pointer;
  transition: background-color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .lab-row:hover {
    background-color: var(--bg-hover);
  }
}

.lab-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: var(--accent-secondary);
}

.lab-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lab-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lab-val {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.lab-group {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 7px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.lab-time {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.lab-del {
  width: 24px;
  height: 24px;
  border-radius: 0px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition:
    border-radius 0.32s var(--ease-m3-spatial-fast),
    background-color 0.18s ease,
    color 0.18s ease;
}

@media (hover: hover) and (pointer: fine) {
  .lab-del:hover {
    border-radius: 12px;
    background-color: var(--accent-danger);
    color: var(--accent-danger-ink);
  }
}

.empty-inspector {
  padding: 28px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.reserved-mark {
  position: relative;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mark-outer {
  position: absolute;
  inset: 0;
  background-color: var(--accent-primary-soft);
}

.mark-core {
  position: relative;
  width: 16px;
  height: 16px;
  background-color: var(--accent-secondary);
}

.empty-title {
  font-size: var(--ui-font-base);
  font-weight: 800;
  color: var(--text-primary);
}

.inspector-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.insp-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background-color: var(--bg-activity);
}

.insp-accent {
  width: 4px;
  height: 28px;
  background-color: var(--accent-primary);
}

.insp-titles {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.insp-name {
  font-size: var(--ui-font-base);
  font-weight: 800;
  color: var(--text-primary);
}

.insp-id {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-family: 'Cascadia Code', 'JetBrains Mono', monospace;
}

.insp-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.desktop-group-list {
  margin-top: 6px;
  max-height: 148px;
  overflow-y: auto;
  border: 1px solid var(--divider-hairline);
  background-color: var(--bg-base);
  display: flex;
  flex-direction: column;
}

.dg-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 9px;
  border-bottom: 1px solid var(--divider-hairline);
  text-align: left;
  font-size: var(--ui-font-sm);
}

.dg-row.active {
  background-color: var(--accent-primary-soft);
}

.dg-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.dg-row.active .dg-bar {
  background-color: var(--accent-primary);
}

.dg-name {
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dg-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  flex-shrink: 0;
}

.hrt-target-section {
  padding: 10px;
  background-color: var(--bg-activity);
  border: 1px solid var(--divider-hairline);
}

.hrt-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  font-size: var(--ui-font-xs);
  flex-wrap: wrap;
}

.hrt-hormone-tag {
  font-weight: 800;
  color: var(--text-primary);
}

.hrt-zone-pill {
  font-weight: 800;
  padding: 1px 7px;
  background-color: var(--bg-activity);
  font-variant-numeric: tabular-nums;
}

.hrt-zone-muted {
  color: var(--text-muted);
}

.hrt-bands-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hrt-band-row {
  display: grid;
  grid-template-columns: 28px 1fr 12px 1fr auto;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  background-color: var(--bg-surface);
  border-left: 3px solid var(--divider-strong);
}

.hrt-band-row[data-band='low'] { border-left-color: #0EA5E9; }
.hrt-band-row[data-band='mid'] { border-left-color: #16A34A; }
.hrt-band-row[data-band='high'] { border-left-color: #D97706; }

.band-label {
  font-size: var(--ui-font-xs);
  font-weight: 800;
  color: var(--text-secondary);
}

.band-input {
  width: 100%;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  background-color: var(--bg-activity);
  border: 1px solid var(--divider-hairline);
  color: var(--text-primary);
  font-size: var(--ui-font-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.band-sep {
  text-align: center;
  color: var(--text-muted);
  font-size: var(--ui-font-xs);
}

.band-unit {
  font-size: 10.5px;
  color: var(--text-muted);
  white-space: nowrap;
}
</style>
