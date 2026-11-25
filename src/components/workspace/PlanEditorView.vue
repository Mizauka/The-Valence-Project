<script setup lang="ts">
import { ref, computed } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import CustomScrollArea from '../ui/CustomScrollArea.vue'
import { usePlan, type PlanDose } from '../../composables/usePlan'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useReminders } from '../../composables/useReminders'
import { formatRouteLabel, type DrugRecord } from '../../engine'

withDefaults(
  defineProps<{
    inSheet?: boolean
  }>(),
  {
    inSheet: false,
  },
)

const {
  editingPlan,
  selectedPlan,
  cancelEdit,
  savePlan,
  addDoseToPlan,
  removeDoseFromPlan,
} = usePlan()
const { allDrugs } = useDrugLibrary()
const { closeTab } = useWorkbench()
const toast = useToast()
const { notificationPermission, requestNotificationPermission } = useReminders()

async function toggleReminder() {
  if (!editingPlan.value) return
  if (!editingPlan.value.reminder) {
    editingPlan.value.reminder = { enabled: true, time: '09:00', intervalDays: 1 }
  } else {
    editingPlan.value.reminder.enabled = !editingPlan.value.reminder.enabled
  }
  if (editingPlan.value.reminder.enabled && notificationPermission.value !== 'granted') {
    await requestNotificationPermission()
  }
}

const drugSearch = ref('')
const selectedDrug = ref<DrugRecord | null>(null)
const doseAmount = ref('')
const doseRoute = ref('oral')
const intervalH = ref('24')
const durationD = ref('7')

const filteredDrugs = computed(() => {
  const q = drugSearch.value.trim().toLowerCase()
  if (!q) return allDrugs.value.filter(d => d.source === 'hrt' || d.source === 'custom').slice(0, 12)
  return allDrugs.value
    .filter(d => d.name.toLowerCase().includes(q) || d.drug_id.toLowerCase().includes(q))
    .slice(0, 18)
})

const activeUnit = computed(() => {
  if (!selectedDrug.value) return 'mg'
  const matched = selectedDrug.value.routes.find(r => r.route === doseRoute.value)
  return matched?.unit || selectedDrug.value.dose_unit || 'mg'
})

function pickDrug(drug: DrugRecord) {
  selectedDrug.value = drug
  doseRoute.value = drug.routes[0]?.route || 'oral'
}

function addItem() {
  const amt = parseFloat(doseAmount.value)
  const iv = parseFloat(intervalH.value)
  const dur = parseFloat(durationD.value)
  if (!selectedDrug.value || !Number.isFinite(amt) || amt <= 0) return
  if (!Number.isFinite(iv) || iv <= 0 || !Number.isFinite(dur) || dur <= 0) return

  const item: PlanDose = {
    drug_id: selectedDrug.value.drug_id,
    drugName: selectedDrug.value.name,
    dose_amount: amt,
    dose_unit: activeUnit.value,
    route: doseRoute.value,
    interval_h: iv,
    duration_d: dur,
  }
  addDoseToPlan(item)
  doseAmount.value = ''
  selectedDrug.value = null
  drugSearch.value = ''
}

async function handleSave() {
  const saved = await savePlan()
  if (saved) {
    toast.success(`方案「${saved.name}」已保存`)
    closeTab('plan-editor')
  }
}

function handleCancel() {
  cancelEdit()
  closeTab('plan-editor')
}
</script>

<template>
  <div v-if="editingPlan" class="plan-editor">
    <div v-if="!inSheet" class="view-header shape-rect">
      <div class="view-title-group">
        <span class="view-accent shape-rect" />
        <h2 class="view-title">{{ selectedPlan ? '编辑用药方案' : '新建用药方案' }}</h2>
      </div>
      <div class="head-actions">
        <button type="button" class="flat-btn" @click="handleCancel">取消</button>
        <button type="button" class="flat-btn primary" @click="handleSave">
          <IconGlyph name="check" :size="13" />
          <span>保存方案</span>
        </button>
      </div>
    </div>

    <div class="editor-grid">
      <section class="editor-box shape-rect">
        <div class="box-head">基本信息与已含药物 ({{ editingPlan.doses.length }})</div>
        <div class="box-body">
          <div class="flat-field">
            <label class="flat-label">方案名称</label>
            <div class="flat-input-box">
              <input
                type="text"
                class="flat-input"
                placeholder="例如：常规周期方案"
                :value="editingPlan.name"
                @input="editingPlan.name = ($event.target as HTMLInputElement).value"
              />
            </div>
          </div>

          <div class="flat-field">
            <label class="flat-label">描述（可选）</label>
            <div class="flat-input-box">
              <input
                type="text"
                class="flat-input"
                placeholder="例如：EV 每 5 天注射 5mg"
                :value="editingPlan.description"
                @input="editingPlan.description = ($event.target as HTMLInputElement).value"
              />
            </div>
          </div>

          <!-- PWA Scheduled Reminder Settings -->
          <div v-if="editingPlan.reminder" class="reminder-card shape-rect">
            <div class="reminder-top">
              <span class="reminder-title">
                <IconGlyph name="bell" :size="13" />
                <span>PWA 定时用药提醒</span>
              </span>
              <button
                type="button"
                class="rem-toggle shape-pill"
                :class="{ active: editingPlan.reminder.enabled }"
                @click="toggleReminder"
              >
                {{ editingPlan.reminder.enabled ? '已开启' : '未开启' }}
              </button>
            </div>

            <div v-if="editingPlan.reminder.enabled" class="grid-2">
              <div class="flat-field">
                <label class="flat-label">提醒时刻</label>
                <div class="flat-input-box">
                  <input
                    type="time"
                    class="flat-input"
                    :value="editingPlan.reminder.time"
                    @input="editingPlan.reminder!.time = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>

              <div class="flat-field">
                <label class="flat-label">重复周期（天）</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    min="1"
                    max="90"
                    step="1"
                    class="flat-input"
                    :value="editingPlan.reminder.intervalDays ?? 1"
                    @input="editingPlan.reminder!.intervalDays = Math.max(1, parseInt(($event.target as HTMLInputElement).value, 10) || 1)"
                  />
                </div>
              </div>
            </div>
          </div>

          <div v-if="editingPlan.doses.length" class="added-list">
            <div v-for="(d, idx) in editingPlan.doses" :key="idx" class="added-row shape-rect">
              <div class="added-info">
                <strong>{{ d.drugName }}</strong>
                <small>
                  {{ d.dose_amount }} {{ d.dose_unit }} · {{ formatRouteLabel(d.route) }} · 每 {{ d.interval_h }}h · 持续 {{ d.duration_d }} 天
                </small>
              </div>
              <button type="button" class="del-btn" @click="removeDoseFromPlan(idx)">
                <IconGlyph name="trash" :size="13" />
              </button>
            </div>
          </div>

          <div v-else class="flat-hint">尚未向此方案添加药物，请在右侧选择药物加入。</div>
        </div>
      </section>

      <section class="editor-box shape-rect">
        <div class="box-head">向方案添加药物</div>
        <div class="box-body">
          <div class="flat-input-box pill">
            <IconGlyph name="search" :size="13" style="color: var(--accent-primary-text); flex-shrink: 0" />
            <input
              type="text"
              class="flat-input"
              placeholder="搜索药物（默认显示 HRT / 自定义）…"
              :value="drugSearch"
              @input="drugSearch = ($event.target as HTMLInputElement).value"
            />
            <button
              v-if="drugSearch"
              type="button"
              class="clear-dot shape-circle"
              title="清空搜索"
              @click="drugSearch = ''"
            >
              <IconGlyph name="close" :size="9" />
            </button>
          </div>

          <CustomScrollArea class="mini-drug-scroll shape-rect">
            <div class="mini-drug-list">
              <div v-if="!filteredDrugs.length" class="mini-drug-empty">未找到匹配的药物</div>
              <button
                v-for="drug in filteredDrugs"
                :key="drug.drug_id"
                type="button"
                class="mini-drug-row shape-rect"
                :class="{ active: selectedDrug?.drug_id === drug.drug_id }"
                @click="pickDrug(drug)"
              >
                <span class="mini-row-bar shape-rect" />
                <span class="mini-drug-name">{{ drug.name }}</span>
                <small class="mini-drug-unit">{{ drug.dose_unit }}</small>
              </button>
            </div>
          </CustomScrollArea>

          <template v-if="selectedDrug">
            <div class="grid-2">
              <div class="flat-field">
                <label class="flat-label">剂量 ({{ activeUnit }})</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    class="flat-input"
                    placeholder="剂量"
                    :value="doseAmount"
                    @input="doseAmount = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>

              <div class="flat-field">
                <label class="flat-label">途径</label>
                <div class="flat-input-box">
                  <select
                    class="flat-select"
                    :value="doseRoute"
                    @change="doseRoute = ($event.target as HTMLSelectElement).value"
                  >
                    <option v-for="r in selectedDrug.routes" :key="r.route" :value="r.route">
                      {{ formatRouteLabel(r.route) }}
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <div class="grid-2">
              <div class="flat-field">
                <label class="flat-label">间隔（小时）</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    step="any"
                    min="0.5"
                    class="flat-input"
                    :value="intervalH"
                    @input="intervalH = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>

              <div class="flat-field">
                <label class="flat-label">持续（天）</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    step="any"
                    min="1"
                    class="flat-input"
                    :value="durationD"
                    @input="durationD = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              class="flat-btn secondary"
              style="width: 100%"
              :disabled="!doseAmount || parseFloat(doseAmount) <= 0"
              @click="addItem"
            >
              <IconGlyph name="plus" :size="13" />
              <span>加入 {{ selectedDrug.name }}</span>
            </button>
          </template>
        </div>
      </section>
    </div>

    <div v-if="inSheet" class="sheet-footer-actions">
      <button type="button" class="flat-btn" style="flex: 1" @click="handleCancel">取消</button>
      <button type="button" class="flat-btn primary" style="flex: 1.6" @click="handleSave">
        <IconGlyph name="check" :size="13" />
        <span>保存方案</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.plan-editor {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--accent-secondary);
}

.view-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.view-accent {
  width: 6px;
  height: 18px;
  background-color: var(--accent-secondary);
}

.view-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.head-actions {
  display: flex;
  gap: 8px;
}

.editor-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  align-items: start;
}

.editor-box {
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
}

.box-head {
  padding: 8px 12px;
  background-color: var(--bg-activity);
  font-size: var(--ui-font-sm);
  font-weight: 800;
}

.box-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.added-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.added-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  background-color: var(--bg-base);
  border-left: 3px solid var(--accent-primary);
}

.added-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--ui-font-md);
}

.added-info small {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.del-btn {
  width: 26px;
  height: 26px;
  border-radius: 0%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition: border-radius 0.25s var(--ease-nonlinear), background-color 0.16s ease, color 0.16s ease;
}

@media (hover: hover) and (pointer: fine) {
  .del-btn:hover {
    border-radius: 50%;
    background-color: var(--accent-danger);
    color: var(--accent-danger-ink);
  }
}

.clear-dot {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.mini-drug-scroll {
  height: 180px;
  border: 1px solid var(--divider-hairline);
  background-color: var(--bg-base);
}

.mini-drug-list {
  display: flex;
  flex-direction: column;
}

.mini-drug-empty {
  padding: 20px 12px;
  text-align: center;
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
}

.mini-drug-row {
  position: relative;
  flex-shrink: 0;
  height: var(--ui-row-height);
  padding: 0 10px 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--ui-font-sm);
  text-align: left;
  color: var(--text-primary);
  transition: background-color 0.14s var(--ease-standard);
}

.mini-drug-row:focus-visible {
  outline: none;
  background-color: var(--bg-hover);
}

@media (hover: hover) and (pointer: fine) {
  .mini-drug-row:hover {
    background-color: var(--bg-hover);
  }
}

.mini-row-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.mini-drug-row.active {
  background-color: var(--accent-primary-soft);
  font-weight: 700;
}

.mini-drug-row.active .mini-row-bar {
  background-color: var(--accent-primary);
}

.mini-drug-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-drug-unit {
  flex-shrink: 0;
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.sheet-footer-actions {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}

.reminder-card {
  padding: 10px;
  background-color: var(--bg-base);
  border-left: 3px solid var(--accent-secondary);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reminder-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.reminder-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--text-primary);
}

.rem-toggle {
  height: 24px;
  padding: 0 11px;
  font-size: var(--ui-font-xs);
  font-weight: 800;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  transition: background-color 0.2s var(--ease-nonlinear), color 0.2s var(--ease-nonlinear);
}

.rem-toggle.active {
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
