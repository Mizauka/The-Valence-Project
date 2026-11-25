<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import SlidingSegmentedControl, { type SegmentOption } from '../ui/SlidingSegmentedControl.vue'
import CustomScrollArea from '../ui/CustomScrollArea.vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { usePlan, type Plan } from '../../composables/usePlan'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { addDosesBatch } from '../../services/engineStore'
import {
  fromLocalDateTimeInputToHours,
  toLocalDateTimeInput,
} from '../../composables/useDateTime'
import {
  doseToMg,
  formatRouteLabel,
  generateUUID,
  type DoseInput,
  type DrugRecord,
  type DrugSource,
} from '../../engine'

withDefaults(
  defineProps<{
    inSheet?: boolean
  }>(),
  {
    inSheet: false,
  },
)

const { allDrugs } = useDrugLibrary()
const { createDose } = useDoseHistory()
const { plans } = usePlan()
const { addDosePresetDrugId, addDosePresetPlanId, closeTab, openCurveTab, isMobile } = useWorkbench()
const toast = useToast()

const sourceOptions: SegmentOption<'all' | DrugSource>[] = [
  { value: 'all', label: '全部' },
  { value: 'hrt', label: 'HRT' },
  { value: 'custom', label: '自定义' },
  { value: 'journal', label: 'Journal' },
]

interface DraftPlanItem {
  drug_id: string
  drugName: string
  amount: string
  unit: string
  route: string
}

const searchQuery = ref('')
const activeSource = ref<'all' | DrugSource>('all')
const selectedDrug = ref<DrugRecord | null>(null)
const doseAmount = ref('')
const selectedRoute = ref('oral')
const dateTime = ref(toLocalDateTimeInput())
const saving = ref(false)
const displayedCount = ref(60)

// Multi-drug plan preset draft (applies plan amounts & routes only, keeping current time)
const activePlanPresetName = ref<string | null>(null)
const draftPlanItems = ref<DraftPlanItem[]>([])

const usablePlans = computed(() => plans.value.filter(p => p.doses.length > 0))

function applyPlanPreset(plan: Plan) {
  if (!plan.doses.length) return
  // Always keep/refresh to current time — only apply plan's amount & route
  dateTime.value = toLocalDateTimeInput()

  if (plan.doses.length === 1) {
    const first = plan.doses[0]!
    const matchedDrug = allDrugs.value.find(d => d.drug_id === first.drug_id)
    if (matchedDrug) {
      activePlanPresetName.value = null
      draftPlanItems.value = []
      selectedDrug.value = matchedDrug
      selectedRoute.value = first.route || matchedDrug.routes[0]?.route || 'oral'
      doseAmount.value = String(first.dose_amount)
      toast.info(`已套用「${plan.name}」的剂量与途径（保持当前时间）`)
      return
    }
  }

  // Multi-drug plan (or fallback if drug record wasn't matched)
  selectedDrug.value = null
  activePlanPresetName.value = plan.name || '未命名方案'
  draftPlanItems.value = plan.doses.map(item => ({
    drug_id: item.drug_id,
    drugName: item.drugName,
    amount: String(item.dose_amount),
    unit: item.dose_unit || 'mg',
    route: item.route || 'oral',
  }))
  toast.info(`已套用「${plan.name}」共 ${plan.doses.length} 项（按当前时间保存）`)
}

function clearPlanPreset() {
  activePlanPresetName.value = null
  draftPlanItems.value = []
}

watch(
  [allDrugs, addDosePresetDrugId],
  ([drugs, presetId]) => {
    if (presetId && drugs.length > 0) {
      const match = drugs.find(d => d.drug_id === presetId)
      if (match) selectDrug(match)
    }
  },
  { immediate: true },
)

watch(
  [plans, allDrugs, addDosePresetPlanId],
  ([planList, drugs, presetPlanId]) => {
    if (!presetPlanId || !planList.length || !drugs.length) return
    const match = planList.find(p => p.id === presetPlanId)
    if (match) {
      applyPlanPreset(match)
      addDosePresetPlanId.value = null
    }
  },
  { immediate: true },
)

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

const displayDrugs = computed(() => filteredDrugs.value.slice(0, displayedCount.value))
const hasMore = computed(() => displayedCount.value < filteredDrugs.value.length)

const availableRoutes = computed(() =>
  selectedDrug.value ? selectedDrug.value.routes : [{ route: 'oral', unit: 'mg' }],
)

const currentDoseUnit = computed(() => {
  const matched = availableRoutes.value.find(r => r.route === selectedRoute.value)
  return matched?.unit || selectedDrug.value?.dose_unit || 'mg'
})

const canSave = computed(() => {
  const amt = parseFloat(doseAmount.value)
  const th = fromLocalDateTimeInputToHours(dateTime.value)
  return selectedDrug.value !== null && Number.isFinite(amt) && amt > 0 && Number.isFinite(th)
})

const canSavePlanPreset = computed(() => {
  const th = fromLocalDateTimeInputToHours(dateTime.value)
  if (!Number.isFinite(th) || draftPlanItems.value.length === 0) return false
  return draftPlanItems.value.some(it => {
    const a = parseFloat(it.amount)
    return Number.isFinite(a) && a > 0
  })
})

function routesForDrugId(drugId: string, fallbackRoute: string, fallbackUnit: string) {
  const d = allDrugs.value.find(item => item.drug_id === drugId)
  return d && d.routes.length > 0 ? d.routes : [{ route: fallbackRoute || 'oral', unit: fallbackUnit || 'mg' }]
}

function selectDrug(drug: DrugRecord) {
  clearPlanPreset()
  selectedDrug.value = drug
  doseAmount.value = ''
  selectedRoute.value = drug.routes[0]?.route || 'oral'
}

function setQuickOffset(minAgo: number) {
  dateTime.value = toLocalDateTimeInput(Date.now() - minAgo * 60_000)
}

async function handleSave() {
  if (!canSave.value || !selectedDrug.value) return
  saving.value = true
  try {
    const amount = parseFloat(doseAmount.value)
    const unit = currentDoseUnit.value
    const density = selectedDrug.value.parameters.density_g_per_ml ?? 1.0
    const amountMg = doseToMg(amount, unit, density)
    const timeH = fromLocalDateTimeInputToHours(dateTime.value)

    await createDose({
      dose_id: generateUUID(),
      drug_id: selectedDrug.value.drug_id,
      dose_amount: amountMg,
      timestamp: timeH,
      route_of_administration: selectedRoute.value,
      input_unit: unit,
    })

    toast.success(`已记录 ${selectedDrug.value.name} ${amount} ${unit}`)
    doseAmount.value = ''
    dateTime.value = toLocalDateTimeInput()
    if (isMobile.value) {
      closeTab('add-dose')
    } else {
      openCurveTab()
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function handleSavePlanPreset() {
  if (!canSavePlanPreset.value) return
  saving.value = true
  try {
    const timeH = fromLocalDateTimeInputToHours(dateTime.value)
    const batch: DoseInput[] = []

    for (const item of draftPlanItems.value) {
      const amt = parseFloat(item.amount)
      if (!Number.isFinite(amt) || amt <= 0) continue
      const drug = allDrugs.value.find(d => d.drug_id === item.drug_id)
      const density = drug?.parameters.density_g_per_ml ?? 1.0
      const unit = item.unit || drug?.dose_unit || 'mg'
      batch.push({
        dose_id: generateUUID(),
        drug_id: item.drug_id,
        dose_amount: doseToMg(amt, unit, density),
        timestamp: timeH,
        route_of_administration: item.route || 'oral',
        input_unit: unit,
      })
    }

    if (batch.length > 0) {
      await addDosesBatch(batch)
      toast.success(`已按当前时间记录方案「${activePlanPresetName.value}」（${batch.length} 条）`)
      clearPlanPreset()
      dateTime.value = toLocalDateTimeInput()
      if (isMobile.value) {
        closeTab('add-dose')
      } else {
        openCurveTab()
      }
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="dose-workspace" :class="{ 'in-sheet': inSheet }">
    <div v-if="!inSheet" class="view-header shape-rect">
      <div class="view-title-group">
        <span class="view-accent shape-rect" />
        <h2 class="view-title">记录用药事件</h2>
      </div>
      <span class="view-sub shape-pill">支持自动单位换算</span>
    </div>

    <!-- Quick-Apply Plan Preset Strip (Copies amount & route only; preserves current time) -->
    <section v-if="usablePlans.length" class="plan-preset-bar shape-rect">
      <div class="preset-head">
        <span class="preset-label">
          <IconGlyph name="calendar" :size="12" />
          <span>套用用药计划</span>
        </span>
        <span class="preset-tip">仅套用量与途径，按当前时间保存</span>
      </div>
      <div class="preset-chips">
        <button
          v-for="p in usablePlans"
          :key="p.id"
          type="button"
          class="preset-chip shape-pill"
          :class="{ active: activePlanPresetName === (p.name || '未命名方案') }"
          @click="applyPlanPreset(p)"
        >
          <span>{{ p.name || '未命名方案' }}</span>
          <small class="preset-count">{{ p.doses.length }}项</small>
        </button>
      </div>
    </section>

    <div class="dose-grid">
      <!-- Left: Drug Selector -->
      <div class="picker-col shape-rect">
        <div class="picker-controls">
          <div class="flat-input-box pill">
            <IconGlyph name="search" :size="13" style="color: var(--accent-primary-text); flex-shrink: 0" />
            <input
              type="text"
              class="flat-input"
              placeholder="搜索药物名称、ID 或分组…"
              :value="searchQuery"
              @input="searchQuery = ($event.target as HTMLInputElement).value; displayedCount = 60"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="clear-dot shape-circle"
              title="清空搜索"
              @click="searchQuery = ''; displayedCount = 60"
            >
              <IconGlyph name="close" :size="9" />
            </button>
          </div>

          <SlidingSegmentedControl
            v-model="activeSource"
            :options="sourceOptions"
            size="sm"
            surface="activity"
            full-width
          />
        </div>

        <CustomScrollArea class="picker-scroll">
          <div class="picker-list">
            <button
              v-for="drug in displayDrugs"
              :key="drug.drug_id"
              type="button"
              class="pick-row shape-rect"
              :class="{ active: selectedDrug?.drug_id === drug.drug_id }"
              @click="selectDrug(drug)"
            >
              <span class="pick-bar shape-rect" />
              <span class="pick-name">{{ drug.name }}</span>
              <span v-if="drug.group_id" class="pick-group shape-pill">{{ drug.group_id }}</span>
              <span class="pick-unit">{{ drug.dose_unit }}</span>
            </button>

            <button
              v-if="hasMore"
              type="button"
              class="load-more-btn shape-rect"
              @click="displayedCount += 60"
            >
              加载更多（剩余 {{ filteredDrugs.length - displayedCount }} 项）
            </button>
          </div>
        </CustomScrollArea>
      </div>

      <!-- Right: Entry Form (Single Drug OR Multi-Drug Plan Preset) -->
      <div class="form-col shape-rect">
        <!-- Multi-Drug Plan Preset Form -->
        <template v-if="activePlanPresetName && draftPlanItems.length">
          <div class="selected-banner shape-rect">
            <div class="sel-meta">
              <strong class="sel-name">方案：{{ activePlanPresetName }}</strong>
              <span class="sel-sub">共 {{ draftPlanItems.length }} 种药物 · 仅套用量与途径，按下方时间保存</span>
            </div>
            <button type="button" class="flat-btn" @click="clearPlanPreset">取消套用</button>
          </div>

          <div class="form-body">
            <div class="preset-items-list">
              <div
                v-for="(item, idx) in draftPlanItems"
                :key="`${item.drug_id}-${idx}`"
                class="preset-item-card shape-rect"
              >
                <div class="preset-item-name">{{ item.drugName }}</div>
                <div class="grid-2">
                  <div class="flat-field">
                    <label class="flat-label">剂量 ({{ item.unit }})</label>
                    <div class="flat-input-box">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="flat-input"
                        :value="item.amount"
                        @input="item.amount = ($event.target as HTMLInputElement).value"
                      />
                    </div>
                  </div>
                  <div class="flat-field">
                    <label class="flat-label">给药途径</label>
                    <div class="flat-input-box">
                      <select
                        class="flat-select"
                        :value="item.route"
                        @change="item.route = ($event.target as HTMLSelectElement).value"
                      >
                        <option
                          v-for="r in routesForDrugId(item.drug_id, item.route, item.unit)"
                          :key="r.route"
                          :value="r.route"
                        >
                          {{ formatRouteLabel(r.route) }}
                        </option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="flat-field">
              <label class="flat-label">用药时间（默认当前时间）</label>
              <div class="flat-input-box">
                <input
                  type="datetime-local"
                  class="flat-input"
                  :value="dateTime"
                  @input="dateTime = ($event.target as HTMLInputElement).value"
                />
              </div>
            </div>

            <div class="quick-chips">
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(0)">现在</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(30)">30 分钟前</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(60)">1 小时前</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(720)">12 小时前</button>
            </div>

            <button
              type="button"
              class="flat-btn primary"
              style="width: 100%; margin-top: 4px"
              :disabled="!canSavePlanPreset || saving"
              @click="handleSavePlanPreset"
            >
              <IconGlyph name="check" :size="14" />
              <span>{{ saving ? '保存中…' : `按当前时间一键记录（${draftPlanItems.length} 项）` }}</span>
            </button>
          </div>
        </template>

        <!-- Single Drug Entry Form -->
        <template v-else-if="selectedDrug">
          <div class="selected-banner shape-rect">
            <div class="sel-meta">
              <strong class="sel-name">{{ selectedDrug.name }}</strong>
              <span class="sel-sub">{{ selectedDrug.group_id ? `曲线分组：${selectedDrug.group_id}` : selectedDrug.drug_id }}</span>
            </div>
            <button type="button" class="flat-btn" @click="selectedDrug = null">更换</button>
          </div>

          <div class="form-body">
            <div class="grid-2">
              <div class="flat-field">
                <label class="flat-label">剂量 ({{ currentDoseUnit }})</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="输入剂量"
                    class="flat-input"
                    :value="doseAmount"
                    @input="doseAmount = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>

              <div class="flat-field">
                <label class="flat-label">给药途径</label>
                <div class="flat-input-box">
                  <select
                    class="flat-select"
                    :value="selectedRoute"
                    @change="selectedRoute = ($event.target as HTMLSelectElement).value"
                  >
                    <option v-for="r in availableRoutes" :key="r.route" :value="r.route">
                      {{ formatRouteLabel(r.route) }} ({{ r.unit }})
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <div class="flat-field">
              <label class="flat-label">用药时间（本地时间）</label>
              <div class="flat-input-box">
                <input
                  type="datetime-local"
                  class="flat-input"
                  :value="dateTime"
                  @input="dateTime = ($event.target as HTMLInputElement).value"
                />
              </div>
            </div>

            <div class="quick-chips">
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(0)">现在</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(30)">30 分钟前</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(60)">1 小时前</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(720)">12 小时前</button>
            </div>

            <button
              type="button"
              class="flat-btn primary"
              style="width: 100%; margin-top: 6px"
              :disabled="!canSave || saving"
              @click="handleSave"
            >
              <IconGlyph name="check" :size="14" />
              <span>{{ saving ? '保存中…' : '保存并查看浓度曲线' }}</span>
            </button>
          </div>
        </template>

        <div v-else class="form-empty">
          <div class="empty-dot shape-circle" />
          <div class="empty-title">请先选择一种物质或套用计划</div>
          <div class="empty-desc">在左侧搜索点击任意药物，或点击上方已保存的周期方案直接套用剂量与给药途径。</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dose-workspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--accent-primary);
}

.view-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.view-accent {
  width: 6px;
  height: 18px;
  background-color: var(--accent-primary);
}

.view-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
}

.view-sub {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 10px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

/* Quick-Apply Plan Strip */
.plan-preset-bar {
  padding: 10px 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  border-left: 3px solid var(--accent-secondary);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preset-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.preset-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--accent-secondary-text);
}

.preset-tip {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.preset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-chip {
  height: 28px;
  padding: 0 11px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  background-color: var(--bg-chip);
  color: var(--text-primary);
  transition: background-color 0.16s var(--ease-standard), color 0.16s var(--ease-standard);
}

.preset-chip.active {
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

@media (hover: hover) and (pointer: fine) {
  .preset-chip:not(.active):hover {
    background-color: var(--accent-secondary-soft);
    color: var(--accent-secondary-text);
  }
}

.preset-count {
  font-size: var(--ui-font-xs);
  opacity: 0.78;
}

.preset-items-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preset-item-card {
  padding: 10px;
  background-color: var(--bg-base);
  border-left: 3px solid var(--accent-primary);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preset-item-name {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.dose-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 14px;
  align-items: start;
}

.picker-col,
.form-col {
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
}

.picker-controls {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--divider-hairline);
}

.picker-scroll {
  height: 320px;
}

.dose-workspace.in-sheet .picker-scroll {
  height: 210px;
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

.picker-list {
  display: flex;
  flex-direction: column;
}

.pick-row {
  position: relative;
  flex-shrink: 0;
  height: var(--ui-row-height);
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  transition: background-color 0.14s var(--ease-standard);
}

.pick-row:focus-visible {
  outline: none;
  background-color: var(--bg-hover);
}

@media (hover: hover) and (pointer: fine) {
  .pick-row:hover {
    background-color: var(--bg-hover);
  }
}

.pick-row.active {
  background-color: var(--accent-primary-soft);
  font-weight: 700;
}

.pick-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.pick-row.active .pick-bar {
  background-color: var(--accent-primary);
}

.pick-name {
  flex: 1;
  min-width: 0;
  font-size: var(--ui-font-md);
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pick-group {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 6px;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
}

.pick-unit {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.load-more-btn {
  height: 34px;
  flex-shrink: 0;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  color: var(--accent-primary-text);
  background-color: var(--bg-activity);
}

.selected-banner {
  padding: 12px;
  background-color: var(--bg-activity);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sel-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sel-name {
  font-size: var(--ui-font-lg);
  font-weight: 800;
  color: var(--text-primary);
}

.sel-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.form-body {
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

.quick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-pill {
  height: 26px;
  padding: 0 11px;
  font-size: var(--ui-font-sm);
  font-weight: 700;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  transition: background-color 0.16s var(--ease-standard), color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .chip-pill:hover {
    background-color: var(--accent-primary-soft);
    color: var(--accent-primary-text);
  }
}

.form-empty {
  padding: 56px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}

.empty-dot {
  width: 14px;
  height: 14px;
  background-color: var(--accent-primary);
}

.empty-title {
  font-size: var(--ui-font-base);
  font-weight: 800;
  color: var(--text-primary);
}

.empty-desc {
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
}
</style>
