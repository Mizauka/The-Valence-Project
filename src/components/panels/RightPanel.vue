<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlEmptyState, VlIcon, VlScrollArea, VlSegmentedControl, VlSelect, VlTabs, type SegmentOption, type TabOption } from '@valance-ui/vue'
import { useWorkbench } from '../../composables/useWorkbench'
import { useCalibration, type CalibrationModelType } from '../../composables/useCalibration'
import { useCalibrationForm, LAB_UNITS } from '../../composables/useCalibrationForm'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useToast } from '../../composables/useToast'
import {
  fromLocalDateTimeInputToHours,
  toLocalDateTimeInput,
  formatEpochHours,
} from '../../composables/useDateTime'
import { doseToMg, formatRouteLabel, type DoseExtras, type LabResult } from '../../engine'
import { getWeightSync } from '../../services/engineStore'
import DoseRouteExtrasFields from '../workspace/DoseRouteExtrasFields.vue'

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
const toast = useToast()

const modelOptions: SegmentOption<CalibrationModelType>[] = [
  { value: 'ratio', label: '比率插值' },
  { value: 'ou-kalman', label: 'OU-卡尔曼' },
]

const rightTabs: TabOption<'calibration' | 'inspector'>[] = [
  { value: 'calibration', label: '血检校准', icon: 'biotech' },
  { value: 'inspector', label: '记录编辑', icon: 'sliders' },
]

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
    toast.success(isEdit ? '已更新血检校准记录' : '已添加血检校准记录')
  }
}

async function handleRemoveLab(id: string) {
  await removeLabById(id)
  toast.success('已删除血检记录')
}

async function handleClearLabs() {
  await clearLabs()
  toast.success('已清空全部血检数据')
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
  toast.success('已更新用药记录')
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
  toast.success('已删除用药记录')
}
</script>

<template>
  <aside class="right-panel shape-rect" aria-label="血检校准与记录检查器">
    <!-- Secondary Sidebar Header Tabs (Desktop) -->
    <VlTabs
      v-if="!hideHeader"
      :model-value="rightTab"
      :items="rightTabs"
      tone="secondary"
      aria-label="检查器模式切换"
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
          <span>{{ showLabForm ? '收起' : '添加' }}</span>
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
                <span class="sec-title">后验校准模型</span>
              </div>
              <VlSegmentedControl
                :model-value="model"
                :options="modelOptions"
                size="md"
                surface="activity"
                full-width
                aria-label="校准算法"
                @update:model-value="setModel"
              />
              <Transition name="panel-fade" mode="out-in">
                <p :key="model" class="sec-desc">
                  {{
                    model === 'ou-kalman'
                      ? 'OU-卡尔曼滤波 + RTS 反向平滑，自动生成 68% 与 95% 置信区间带。'
                      : '基于实测值与预测值比率的分段线性插值，适合少量血检点。'
                  }}
                </p>
              </Transition>
            </section>

          <!-- Collapsible Inline Lab Entry Form -->
          <div class="form-collapse" :class="{ open: showLabForm }">
            <div class="form-collapse-inner">
              <div class="inline-form shape-rect">
                <div class="form-head">
                  <span class="form-title">{{ calForm.editingId.value ? '编辑血检值' : '录入血检实测值' }}</span>
                </div>

                <div class="flat-field">
                  <label class="flat-label">采血时间（本地）</label>
                  <div class="flat-input-box">
                    <input
                      type="datetime-local"
                      class="flat-input"
                      :value="calForm.dateTime.value"
                      @input="calForm.dateTime.value = ($event.target as HTMLInputElement).value"
                    />
                  </div>
                </div>

                <div class="grid-2">
                  <div class="flat-field">
                    <label class="flat-label">实测浓度</label>
                    <div class="flat-input-box">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="如 180"
                        class="flat-input"
                        :value="calForm.concValue.value"
                        @input="calForm.concValue.value = ($event.target as HTMLInputElement).value"
                      />
                    </div>
                  </div>

                  <div class="flat-field">
                    <label class="flat-label">单位</label>
                    <VlSelect
                      :model-value="calForm.unit.value"
                      :options="LAB_UNITS.map((u) => ({ value: u, label: u }))"
                      @update:model-value="(val) => (calForm.unit.value = String(val))"
                    />
                  </div>
                </div>

                <div class="flat-field">
                  <label class="flat-label">目标分组（如 E2 / CPA）</label>
                  <div class="flat-input-box">
                    <input
                      list="valence-right-groups"
                      placeholder="留空则应用于全部"
                      class="flat-input"
                      :value="calForm.groupId.value"
                      @input="calForm.groupId.value = ($event.target as HTMLInputElement).value"
                    />
                  </div>
                  <datalist id="valence-right-groups">
                    <option v-for="g in calForm.availableGroups.value" :key="g" :value="g" />
                  </datalist>
                </div>

                <button
                  type="button"
                  class="flat-btn primary"
                  style="width: 100%"
                  :disabled="!calForm.canSave.value"
                  @click="handleSaveLab"
                >
                  <VlIcon name="check" :size="13" />
                  <span>{{ calForm.editingId.value ? '更新血检值' : '保存血检值' }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Lab Results List -->
          <section class="cal-section">
            <div class="sec-head">
              <span class="sec-title">实测血检记录 ({{ filteredLabs.length }})</span>
              <button
                v-if="filteredLabs.length"
                type="button"
                class="text-link danger"
                @click="handleClearLabs"
              >
                清空
              </button>
            </div>

            <div v-if="!filteredLabs.length" class="empty-note">
              尚未添加血检实测值。点击右上角「添加」录入化验单数据，支持按分子量自动换算 pmol/L、nmol/L。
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
                    <span class="lab-group shape-pill">{{ lab.group_id || '全部' }}</span>
                  </div>
                  <div class="lab-time">{{ formatEpochHours(lab.time_h) }}</div>
                </div>
                <button
                  type="button"
                  class="lab-del"
                  title="删除记录"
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
              title="未选中用药记录"
              description="在左侧时间线点击任意用药记录即可在此原地编辑剂量、途径与时刻，曲线会即时重算。"
            />

            <div v-else class="inspector-form">
            <div class="insp-header shape-rect">
              <span class="insp-accent shape-rect" />
              <div class="insp-titles">
                <strong class="insp-name">{{ activeDose.drugName }}</strong>
                <small class="insp-id">{{ activeDose.drug_id }}</small>
              </div>
            </div>

            <div class="grid-2">
              <div v-if="!isPatchRemoveRoute" class="flat-field">
                <label class="flat-label">剂量 ({{ activeUnit }})</label>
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
                <label class="flat-label">给药途径</label>
                <VlSelect
                  v-model="editRoute"
                  :options="availableRoutes.map((r) => ({ value: r.route, label: formatRouteLabel(r.route) }))"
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
              <label class="flat-label">用药时间（本地）</label>
              <div class="flat-input-box">
                <input
                  type="datetime-local"
                  class="flat-input"
                  :value="editDateTime"
                  @input="editDateTime = ($event.target as HTMLInputElement).value"
                />
              </div>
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
                <span>保存修改</span>
              </button>
              <button
                type="button"
                class="flat-btn danger"
                style="flex: 1"
                @click="handleDeleteDose"
              >
                <VlIcon name="trash" :size="13" />
                <span>{{ confirmDelete ? '确认删除' : '删除' }}</span>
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
</style>
