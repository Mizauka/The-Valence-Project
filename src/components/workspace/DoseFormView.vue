<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlButton, VlDateTimePicker, VlDialog, VlIcon, VlInput, VlSegmentedControl, VlScrollArea, VlSelect, type SegmentOption } from '@valance-ui/vue'
import { matchesDrugQuery, useDrugLibrary } from '../../composables/useDrugLibrary'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { usePlan, type Plan } from '../../composables/usePlan'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useAppPreferences } from '../../composables/useAppPreferences'
import { addDosesBatch, getWeightSync } from '../../services/engineStore'
import {
  fromLocalDateTimeInputToHours,
  toLocalDateTimeInput,
} from '../../composables/useDateTime'
import {
  classifyDrugDdiGroup,
  doseToMg,
  evaluateDoseSeverity,
  formatDoseAmount,
  generateUUID,
  getDosageTiers,
  isEffectJournalDrug,
  lookupClassInteraction,
  mgToDoseUnit,
  type DoseExtras,
  type DoseInput,
  type DrugRecord,
  type DrugSource,
} from '../../engine'
import {
  getDrugPrimaryName,
  getDrugSecondaryName,
  getLocalizedRouteLabel,
  resolveDisplayDrugName,
  useTvpI18n,
} from '../../i18n'
import DoseRouteExtrasFields from './DoseRouteExtrasFields.vue'

withDefaults(
  defineProps<{
    inSheet?: boolean
  }>(),
  {
    inSheet: false,
  },
)

const { allDrugs } = useDrugLibrary()
const { doses, createDose } = useDoseHistory()
const { plans } = usePlan()
const { showJournalDrugs } = useAppPreferences()
const {
  addDosePresetDrugId,
  addDosePresetPlanId,
  addDoseOpenNonce,
  closeTab,
  openCurveTab,
  isMobile,
} = useWorkbench()
const toast = useToast()
const { t, locale } = useTvpI18n()

const isEn = computed(() => locale.value === 'en')
const mobilePickerOpen = ref(false)

const sourceOptions = computed<SegmentOption<'all' | DrugSource>[]>(() => {
  const opts: SegmentOption<'all' | DrugSource>[] = [
    { value: 'all', label: t.value.drugSources.all },
    { value: 'hrt', label: t.value.drugSources.hrt },
    { value: 'custom', label: t.value.drugSources.custom },
  ]
  if (showJournalDrugs.value) {
    opts.push({ value: 'journal', label: t.value.drugSources.journal })
  }
  return opts
})

watch(showJournalDrugs, (enabled) => {
  if (!enabled && activeSource.value === 'journal') {
    activeSource.value = 'all'
  }
})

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
const doseExtras = ref<DoseExtras>({})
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
      toast.info(t.value.doseForm.appliedSingleToast(plan.name || t.value.plans.unnamed))
      return
    }
  }

  // Multi-drug plan (or fallback if drug record wasn't matched)
  selectedDrug.value = null
  activePlanPresetName.value = plan.name || t.value.plans.unnamed
  draftPlanItems.value = plan.doses.map(item => ({
    drug_id: item.drug_id,
    drugName: item.drugName,
    amount: String(item.dose_amount),
    unit: item.dose_unit || 'mg',
    route: item.route || 'oral',
  }))
  toast.info(t.value.doseForm.appliedMultiToast(plan.name || t.value.plans.unnamed, plan.doses.length))
}

function clearPlanPreset() {
  activePlanPresetName.value = null
  draftPlanItems.value = []
}

watch(
  addDoseOpenNonce,
  () => {
    dateTime.value = toLocalDateTimeInput()
  },
)

watch(
  [allDrugs, addDosePresetDrugId, addDoseOpenNonce],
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
  const allowJournal = showJournalDrugs.value
  return allDrugs.value.filter(d => {
    if (!allowJournal && d.source === 'journal') return false
    if (activeSource.value !== 'all' && d.source !== activeSource.value) return false
    return matchesDrugQuery(d, q)
  })
})

const selectedJournalTiers = computed(() => {
  if (!selectedDrug.value || !isEffectJournalDrug(selectedDrug.value)) return null
  return getDosageTiers(selectedDrug.value, selectedRoute.value)
})

const liveDoseEval = computed(() => {
  const tiers = selectedJournalTiers.value
  if (!tiers || !selectedDrug.value) return null
  const rawAmt = parseFloat(doseAmount.value)
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) return null
  const density = selectedDrug.value.parameters.density_g_per_ml ?? 1.0
  const weightKg = getWeightSync()
  const mg = doseToMg(rawAmt, currentDoseUnit.value, density, weightKg)
  const inTierUnit = mgToDoseUnit(mg, tiers.unit, density, weightKg)
  return evaluateDoseSeverity(inTierUnit, tiers)
})

const pendingDdiAlerts = computed(() => {
  if (!selectedDrug.value || !isEffectJournalDrug(selectedDrug.value)) return []
  const myClass = classifyDrugDdiGroup(selectedDrug.value)
  if (!myClass) return []
  const drugMap = new Map(allDrugs.value.map(d => [d.drug_id, d]))
  const targetH = fromLocalDateTimeInputToHours(dateTime.value)
  const refH = Number.isFinite(targetH) ? targetH : Date.now() / 3_600_000
  const seen = new Set<string>()
  const alerts: Array<{ id: string; otherName: string; severity: string; summary: string }> = []

  for (const d of doses.value) {
    if (d.drug_id === selectedDrug.value.drug_id) continue
    if (Math.abs(refH - d.time_h) > 24) continue
    if (seen.has(d.drug_id)) continue
    seen.add(d.drug_id)
    const otherDrug = drugMap.get(d.drug_id)
    const otherClass = classifyDrugDdiGroup(otherDrug)
    if (!otherClass) continue
    const hit = lookupClassInteraction(myClass, otherClass)
    if (!hit || hit.severity === 'low_risk') continue
    alerts.push({
      id: `${selectedDrug.value.drug_id}-${d.drug_id}`,
      otherName: otherDrug ? getDrugPrimaryName(otherDrug, locale.value) : d.drugName,
      severity: hit.severity,
      summary: isEn.value ? hit.enSummary : hit.zhSummary,
    })
  }
  return alerts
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

const isPatchRemoveRoute = computed(() => selectedRoute.value.toLowerCase() === 'patchremove')

const canSave = computed(() => {
  const th = fromLocalDateTimeInputToHours(dateTime.value)
  if (selectedDrug.value === null || !Number.isFinite(th)) return false
  if (isPatchRemoveRoute.value) return true
  const amt = parseFloat(doseAmount.value)
  if (Number.isFinite(amt) && amt > 0) return true
  const rLow = selectedRoute.value.toLowerCase()
  return (rLow === 'patchapply' || rLow === 'pellet') && (doseExtras.value.release_rate_ug_day ?? 0) > 0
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
  doseExtras.value = {}
  mobilePickerOpen.value = false
}

function setQuickOffset(minAgo: number) {
  dateTime.value = toLocalDateTimeInput(Date.now() - minAgo * 60_000)
}

async function handleSave() {
  if (!canSave.value || !selectedDrug.value) return
  saving.value = true
  try {
    const rawAmt = parseFloat(doseAmount.value)
    const amount = isPatchRemoveRoute.value || !Number.isFinite(rawAmt) ? 0 : rawAmt
    const unit = currentDoseUnit.value
    const density = selectedDrug.value.parameters.density_g_per_ml ?? 1.0
    const weightKg = getWeightSync()
    const amountMg = isPatchRemoveRoute.value ? 0 : doseToMg(amount, unit, density, weightKg)
    const timeH = fromLocalDateTimeInputToHours(dateTime.value)

    const extrasPayload: DoseExtras = { ...doseExtras.value }
    if (selectedRoute.value.toLowerCase() === 'patchapply' && unit.toLowerCase().includes('/d') && amount > 0 && !extrasPayload.release_rate_ug_day) {
      extrasPayload.release_rate_ug_day = amount
    }
    const hasExtras = Object.keys(extrasPayload).length > 0

    await createDose({
      dose_id: generateUUID(),
      drug_id: selectedDrug.value.drug_id,
      dose_amount: amountMg,
      timestamp: timeH,
      route_of_administration: selectedRoute.value,
      input_unit: unit,
      ...(hasExtras ? { extras: extrasPayload } : {}),
    })

    toast.success(
      isPatchRemoveRoute.value
        ? t.value.doseForm.recordedPatchRemove(getDrugPrimaryName(selectedDrug.value, locale.value))
        : t.value.doseForm.recordedDose(getDrugPrimaryName(selectedDrug.value, locale.value), amount, unit),
    )
    doseAmount.value = ''
    doseExtras.value = {}
    dateTime.value = toLocalDateTimeInput()
    if (isMobile.value) {
      closeTab('add-dose')
    } else {
      openCurveTab()
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : t.value.errors.saveFailed)
  } finally {
    saving.value = false
  }
}

async function handleSavePlanPreset() {
  if (!canSavePlanPreset.value) return
  saving.value = true
  try {
    const timeH = fromLocalDateTimeInputToHours(dateTime.value)
    const weightKg = getWeightSync()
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
        dose_amount: doseToMg(amt, unit, density, weightKg),
        timestamp: timeH,
        route_of_administration: item.route || 'oral',
        input_unit: unit,
      })
    }

    if (batch.length > 0) {
      await addDosesBatch(batch)
      toast.success(t.value.doseForm.savedBatchToast(activePlanPresetName.value!, batch.length))
      clearPlanPreset()
      dateTime.value = toLocalDateTimeInput()
      if (isMobile.value) {
        closeTab('add-dose')
      } else {
        openCurveTab()
      }
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : t.value.errors.saveFailed)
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
        <h2 class="view-title">{{ t.doseForm.title }}</h2>
      </div>
      <span class="view-sub shape-pill">{{ t.doseForm.autoConvertBadge }}</span>
    </div>

    <!-- Quick-Apply Plan Preset Strip (Copies amount & route only; preserves current time) -->
    <section v-if="usablePlans.length" class="plan-preset-bar shape-rect">
      <div class="preset-head">
        <span class="preset-label">
          <VlIcon name="calendar" :size="12" />
          <span>{{ t.doseForm.applyPlanTitle }}</span>
        </span>
        <span class="preset-tip">{{ t.doseForm.applyPlanTip }}</span>
      </div>
      <div class="preset-chips">
        <button
          v-for="p in usablePlans"
          :key="p.id"
          type="button"
          class="preset-chip shape-pill"
          :class="{ active: activePlanPresetName === (p.name || t.plans.unnamed) }"
          @click="applyPlanPreset(p)"
        >
          <span>{{ p.name || t.plans.unnamed }}</span>
          <small class="preset-count">{{ t.doseForm.presetCount(p.doses.length) }}</small>
        </button>
      </div>
    </section>

    <div class="dose-grid" :class="{ 'mobile-single': isMobile }">
      <!-- Desktop Left: Inline Drug Selector (unchanged on desktop) -->
      <div v-if="!isMobile" class="picker-col shape-rect">
        <div class="picker-controls">
          <div class="flat-input-box pill">
            <VlIcon name="search" :size="13" style="color: var(--accent-primary-text); flex-shrink: 0" />
            <input
              type="text"
              class="flat-input"
              :placeholder="t.doseForm.searchPlaceholder"
              :value="searchQuery"
              @input="searchQuery = ($event.target as HTMLInputElement).value; displayedCount = 60"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="clear-dot shape-circle"
              :title="t.doseForm.clearSearchTitle"
              @click="searchQuery = ''; displayedCount = 60"
            >
              <VlIcon name="close" :size="9" />
            </button>
          </div>

          <VlSegmentedControl
            v-model="activeSource"
            :options="sourceOptions"
            size="md"
            surface="activity"
            full-width
          />
        </div>

        <VlScrollArea class="picker-scroll">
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
              <span class="pick-name">
                {{ getDrugPrimaryName(drug, locale) }}
                <small v-if="getDrugSecondaryName(drug, locale)" class="pick-zh"> · {{ getDrugSecondaryName(drug, locale) }}</small>
              </span>
              <span v-if="drug.group_id || drug.category" class="pick-group shape-pill">{{ drug.group_id || drug.category }}</span>
              <span class="pick-unit">{{ drug.dose_unit }}</span>
            </button>

            <button
              v-if="hasMore"
              type="button"
              class="load-more-btn shape-rect"
              @click="displayedCount += 60"
            >
              {{ t.doseForm.loadMore(filteredDrugs.length - displayedCount) }}
            </button>
          </div>
        </VlScrollArea>
      </div>

      <!-- Mobile Drug Picker Trigger Button (opens Dialog) -->
      <VlButton
        v-else
        variant="outline"
        shape="rect"
        block
        icon="flask"
        icon-right="chevron-right"
        class="mobile-picker-btn"
        @click="mobilePickerOpen = true"
      >
        {{ selectedDrug ? getDrugPrimaryName(selectedDrug, locale) : (isEn ? 'Select substance...' : '选择物质...') }}
      </VlButton>

      <!-- Right: Entry Form (Single Drug OR Multi-Drug Plan Preset) -->
      <div class="form-col shape-rect">
        <!-- Multi-Drug Plan Preset Form -->
        <template v-if="activePlanPresetName && draftPlanItems.length">
          <div class="selected-banner shape-rect">
            <div class="sel-meta">
              <strong class="sel-name">{{ t.doseForm.planPrefix(activePlanPresetName) }}</strong>
              <span class="sel-sub">{{ t.doseForm.planSub(draftPlanItems.length) }}</span>
            </div>
            <button type="button" class="flat-btn" @click="clearPlanPreset">{{ t.doseForm.cancelPreset }}</button>
          </div>

          <div class="form-body">
            <div class="preset-items-list">
              <div
                v-for="(item, idx) in draftPlanItems"
                :key="`${item.drug_id}-${idx}`"
                class="preset-item-card shape-rect"
              >
                <div class="preset-item-name">{{ resolveDisplayDrugName(item.drug_id, item.drugName, allDrugs, locale) }}</div>
                <div class="grid-2">
                  <div class="flat-field">
                    <label class="flat-label">{{ t.doseForm.amountLabel(item.unit) }}</label>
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
                    <label class="flat-label">{{ t.doseForm.routeLabel }}</label>
                    <VlSelect
                      v-model="item.route"
                      :options="routesForDrugId(item.drug_id, item.route, item.unit).map((r) => ({ value: r.route, label: getLocalizedRouteLabel(r.route, locale) }))"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div class="flat-field">
              <label class="flat-label">{{ t.doseForm.planTimeLabel }}</label>
              <VlDateTimePicker v-model="dateTime" />
            </div>

            <div class="quick-chips">
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(0)">{{ t.doseForm.quickNow }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(30)">{{ t.doseForm.quick30m }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(60)">{{ t.doseForm.quick1h }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(720)">{{ t.doseForm.quick12h }}</button>
            </div>

            <button
              type="button"
              class="flat-btn primary"
              style="width: 100%; margin-top: 4px"
              :disabled="!canSavePlanPreset || saving"
              @click="handleSavePlanPreset"
            >
              <VlIcon name="check" :size="14" />
              <span>{{ saving ? t.doseForm.savingBtn : t.doseForm.savePlanBtn(draftPlanItems.length) }}</span>
            </button>
          </div>
        </template>

        <!-- Single Drug Entry Form -->
        <template v-else-if="selectedDrug">
          <div class="selected-banner shape-rect">
            <div class="sel-meta">
              <strong class="sel-name">
                {{ getDrugPrimaryName(selectedDrug, locale) }}
                <small v-if="getDrugSecondaryName(selectedDrug, locale)" class="pick-zh"> · {{ getDrugSecondaryName(selectedDrug, locale) }}</small>
              </strong>
              <span class="sel-sub">{{ selectedDrug.group_id ? t.doseForm.groupPrefix(selectedDrug.group_id) : selectedDrug.drug_id }}</span>
            </div>
            <button type="button" class="flat-btn" @click="isMobile ? (mobilePickerOpen = true) : (selectedDrug = null)">{{ t.doseForm.changeDrugBtn }}</button>
          </div>

          <div class="form-body">
            <!-- Journal 4-Tier Harm-Reduction Dosage Range (Light / Common / Strong / Dangerous) -->
            <div v-if="selectedJournalTiers" class="tier-box shape-rect">
              <div class="tier-head">
                <span class="tier-title">{{ isEn ? 'Dosage Tiers' : '使用区间' }}</span>
                <span v-if="liveDoseEval" class="tier-live-badge shape-pill" :style="{ color: liveDoseEval.color }">
                  <span class="live-dots">
                    <span
                      v-for="n in Math.min(12, liveDoseEval.dots)"
                      :key="n"
                      class="mini-dot shape-circle"
                      :style="{ backgroundColor: liveDoseEval.color }"
                    />
                  </span>
                  <span>
                    {{
                      liveDoseEval.tier === 'danger'
                        ? (isEn ? 'Danger' : '危险')
                        : liveDoseEval.tier === 'strong'
                          ? (isEn ? 'Strong' : '重')
                          : liveDoseEval.tier === 'common'
                            ? (isEn ? 'Common' : '常规')
                            : (isEn ? 'Light' : '轻')
                    }}
                    <template v-if="liveDoseEval.dangerRatio >= 1.5"> {{ liveDoseEval.dangerRatio.toFixed(1) }}×</template>
                  </span>
                </span>
              </div>
              <div class="tier-grid">
                <div class="tier-cell shape-rect" :class="{ active: liveDoseEval?.tier === 'light' }" data-tier="light">
                  <span class="tier-name">{{ isEn ? 'Light' : '轻' }}</span>
                  <strong class="tier-val">&lt; {{ formatDoseAmount(selectedJournalTiers.common) }} {{ selectedJournalTiers.unit }}</strong>
                </div>
                <div class="tier-cell shape-rect" :class="{ active: liveDoseEval?.tier === 'common' }" data-tier="common">
                  <span class="tier-name">{{ isEn ? 'Common' : '常规' }}</span>
                  <strong class="tier-val">{{ formatDoseAmount(selectedJournalTiers.common) }}–{{ formatDoseAmount(selectedJournalTiers.strong) }}</strong>
                </div>
                <div class="tier-cell shape-rect" :class="{ active: liveDoseEval?.tier === 'strong' }" data-tier="strong">
                  <span class="tier-name">{{ isEn ? 'Strong' : '重' }}</span>
                  <strong class="tier-val">{{ formatDoseAmount(selectedJournalTiers.strong) }}–{{ formatDoseAmount(selectedJournalTiers.danger) }}</strong>
                </div>
                <div class="tier-cell shape-rect" :class="{ active: liveDoseEval?.tier === 'danger' }" data-tier="danger">
                  <span class="tier-name">{{ isEn ? 'Danger' : '危险' }}</span>
                  <strong class="tier-val">≥ {{ formatDoseAmount(selectedJournalTiers.danger) }} {{ selectedJournalTiers.unit }}</strong>
                </div>
              </div>
            </div>

            <!-- Live DDI Interaction Alert against Recent 24h Doses -->
            <div v-if="pendingDdiAlerts.length > 0" class="ddi-alert-stack">
              <div
                v-for="al in pendingDdiAlerts"
                :key="al.id"
                class="ddi-alert-card shape-rect"
                :data-sev="al.severity"
              >
                <div class="ddi-alert-head">
                  <VlIcon name="warning" :size="13" />
                  <strong>{{ isEn ? `Interaction with ${al.otherName}` : `与近期 ${al.otherName} 存在联用风险` }}</strong>
                </div>
                <p class="ddi-alert-desc">{{ al.summary }}</p>
              </div>
            </div>
            <div class="grid-2">
              <div v-if="!isPatchRemoveRoute" class="flat-field">
                <label class="flat-label">{{ t.doseForm.amountLabel(currentDoseUnit) }}</label>
                <div class="flat-input-box">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    :placeholder="t.doseForm.amountPlaceholder"
                    class="flat-input"
                    :value="doseAmount"
                    @input="doseAmount = ($event.target as HTMLInputElement).value"
                  />
                </div>
              </div>

              <div class="flat-field" :style="isPatchRemoveRoute ? 'grid-column: span 2' : ''">
                <label class="flat-label">{{ t.doseForm.routeLabel }}</label>
                <VlSelect
                  v-model="selectedRoute"
                  :options="availableRoutes.map((r) => ({ value: r.route, label: `${getLocalizedRouteLabel(r.route, locale)} (${r.unit})` }))"
                />
              </div>
            </div>

            <DoseRouteExtrasFields
              v-model="doseExtras"
              :drug="selectedDrug"
              :route="selectedRoute"
              :unit="currentDoseUnit"
            />

            <div class="flat-field">
              <label class="flat-label">{{ t.doseForm.doseTimeLabel }}</label>
              <VlDateTimePicker v-model="dateTime" />
            </div>

            <div class="quick-chips">
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(0)">{{ t.doseForm.quickNow }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(30)">{{ t.doseForm.quick30m }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(60)">{{ t.doseForm.quick1h }}</button>
              <button type="button" class="chip-pill shape-pill" @click="setQuickOffset(720)">{{ t.doseForm.quick12h }}</button>
            </div>

            <button
              type="button"
              class="flat-btn primary"
              style="width: 100%; margin-top: 6px"
              :disabled="!canSave || saving"
              @click="handleSave"
            >
              <VlIcon name="check" :size="14" />
              <span>{{ saving ? t.doseForm.savingBtn : t.doseForm.saveAndViewBtn }}</span>
            </button>
          </div>
        </template>

        <div v-else class="form-empty">
          <div class="empty-dot shape-circle" />
          <div class="empty-title">{{ t.doseForm.emptyTitle }}</div>
          <div class="empty-desc">{{ t.doseForm.emptyDesc }}</div>
        </div>
      </div>
    </div>

    <!-- Mobile Substance Picker Dialog -->
    <VlDialog
      :open="mobilePickerOpen"
      :title="isEn ? 'Select Substance' : '选择物质'"
      width="min(460px, 94vw)"
      @update:open="(v) => (mobilePickerOpen = v)"
    >
      <div class="dialog-picker-body">
        <VlInput
          :model-value="searchQuery"
          shape="pill"
          prefix-icon="search"
          clearable
          :placeholder="t.doseForm.searchPlaceholder"
          @update:model-value="(val) => { searchQuery = val; displayedCount = 60 }"
        />

        <VlSegmentedControl
          v-model="activeSource"
          :options="sourceOptions"
          size="md"
          surface="activity"
          full-width
        />

        <VlScrollArea class="dialog-picker-scroll">
          <div class="picker-list">
            <button
              v-for="drug in displayDrugs"
              :key="`dlg-${drug.drug_id}`"
              type="button"
              class="pick-row shape-rect"
              :class="{ active: selectedDrug?.drug_id === drug.drug_id }"
              @click="selectDrug(drug)"
            >
              <span class="pick-bar shape-rect" />
              <span class="pick-name">
                {{ getDrugPrimaryName(drug, locale) }}
                <small v-if="getDrugSecondaryName(drug, locale)" class="pick-zh"> · {{ getDrugSecondaryName(drug, locale) }}</small>
              </span>
              <span v-if="drug.group_id || drug.category" class="pick-group shape-pill">{{ drug.group_id || drug.category }}</span>
              <span class="pick-unit">{{ drug.dose_unit }}</span>
            </button>

            <button
              v-if="hasMore"
              type="button"
              class="load-more-btn shape-rect"
              @click="displayedCount += 60"
            >
              {{ t.doseForm.loadMore(filteredDrugs.length - displayedCount) }}
            </button>
          </div>
        </VlScrollArea>
      </div>
    </VlDialog>
  </div>
</template>

<style scoped>
.dose-workspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dose-grid.mobile-single {
  grid-template-columns: 1fr;
}

.mobile-picker-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-strong);
  text-align: left;
}

.mpt-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.mpt-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.mpt-label {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-weight: 700;
}

.mpt-val {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dialog-picker-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dialog-picker-scroll {
  height: min(52dvh, 380px);
  border: 1px solid var(--divider-hairline);
  background-color: var(--bg-base);
}

.tier-box {
  padding: 9px 10px;
  background-color: var(--bg-activity);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.tier-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.tier-title {
  font-size: var(--ui-font-xs);
  font-weight: 800;
  color: var(--text-secondary);
}

.tier-live-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-xs);
  font-weight: 800;
  padding: 1px 8px;
  background-color: var(--bg-surface);
}

.live-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.mini-dot {
  width: 6px;
  height: 6px;
}

.tier-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

@media (max-width: 520px) {
  .tier-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.tier-cell {
  padding: 6px 7px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  border-top: 3px solid var(--divider-strong);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tier-cell[data-tier='light'] { border-top-color: #16A34A; }
.tier-cell[data-tier='common'] { border-top-color: #0284C7; }
.tier-cell[data-tier='strong'] { border-top-color: #D97706; }
.tier-cell[data-tier='danger'] { border-top-color: #DC2626; }

.tier-cell.active {
  background-color: var(--bg-elevated);
  border-color: var(--text-primary);
}

.tier-name {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
}

.tier-val {
  font-size: 11px;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.ddi-alert-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ddi-alert-card {
  padding: 8px 10px;
  background-color: rgba(220, 38, 38, 0.08);
  border: 1px solid rgba(220, 38, 38, 0.32);
  border-left: 4px solid #DC2626;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ddi-alert-card[data-sev='caution'] {
  background-color: rgba(217, 119, 6, 0.08);
  border-color: rgba(217, 119, 6, 0.32);
  border-left-color: #D97706;
}

.ddi-alert-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--ui-font-xs);
  color: #DC2626;
}

.ddi-alert-card[data-sev='caution'] .ddi-alert-head {
  color: #D97706;
}

.ddi-alert-desc {
  font-size: var(--ui-font-xs);
  line-height: 1.45;
  color: var(--text-secondary);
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

.pick-zh {
  font-size: var(--ui-font-xs);
  font-weight: 400;
  color: var(--text-muted);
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
