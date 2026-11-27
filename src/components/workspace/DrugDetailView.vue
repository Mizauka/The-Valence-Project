<script setup lang="ts">
import { computed, ref } from 'vue'
import { VlIcon } from '@valance-ui/vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { isEffectJournalDrug } from '../../engine'
import { getDrugPrimaryName, getDrugSecondaryName, getLocalizedRouteLabel, useTvpI18n } from '../../i18n'

const props = defineProps<{
  drugId: string
}>()

const { allDrugs, removeDrug } = useDrugLibrary()
const { openAddDoseTab, openCustomDrugTab, openCreditsTab, closeTab } = useWorkbench()
const toast = useToast()
const { t, locale } = useTvpI18n()

const confirmDel = ref(false)
const drug = computed(() => allDrugs.value.find(d => d.drug_id === props.drugId) ?? null)

function formatPhaseH(h?: number): string {
  if (h === undefined || !Number.isFinite(h)) return '—'
  if (h < 1 / 60) return t.value.drugDetail.secUnit(Math.round(h * 3600))
  if (h < 1) return t.value.drugDetail.minUnit(Math.round(h * 60))
  return t.value.drugDetail.hourUnit(Number(h.toPrecision(3)))
}

const modelLabel = computed(() => {
  const m = drug.value?.model_type
  if (!m) return ''
  return t.value.drugDetail.models[m] ?? m
})

async function handleDelete() {
  if (!drug.value || drug.value.source !== 'custom') return
  if (!confirmDel.value) {
    confirmDel.value = true
    return
  }
  const id = drug.value.drug_id
  const name = getDrugPrimaryName(drug.value, locale.value)
  await removeDrug(id)
  closeTab(`drug:${id}`)
  toast.success(t.value.drugDetail.deletedToast(name))
}
</script>

<template>
  <div v-if="drug" class="detail-view">
    <div class="detail-head shape-rect">
      <div class="head-left">
        <span class="head-bar shape-rect" />
        <div>
          <h2 class="head-name">
            {{ getDrugPrimaryName(drug, locale) }}
            <span v-if="getDrugSecondaryName(drug, locale)" class="head-zh">· {{ getDrugSecondaryName(drug, locale) }}</span>
          </h2>
          <div class="head-badges">
            <span class="badge primary shape-pill">{{ drug.source.toUpperCase() }}</span>
            <span v-if="drug.group_id" class="badge secondary shape-pill">{{ t.drugDetail.groupBadge(drug.group_id) }}</span>
            <span v-if="drug.category" class="badge neutral shape-pill">{{ drug.category }}</span>
            <span
              v-for="tag in (drug.tags ?? [])"
              :key="tag"
              class="badge secondary shape-pill"
            >
              #{{ tag }}
            </span>
            <span v-if="isEffectJournalDrug(drug)" class="badge secondary shape-pill">{{ t.drugDetail.journalBadge }}</span>
            <span class="badge neutral shape-pill">{{ modelLabel }}</span>
            <span v-if="drug.allometric_weight" class="badge neutral shape-pill">{{ t.drugDetail.allometricBadge }}</span>
            <span v-if="drug.estimated_pk" class="badge neutral shape-pill">{{ t.drugDetail.estimatedBadge }}</span>
          </div>
          <div v-if="drug.aliases?.length" class="alias-row">
            <span v-for="al in drug.aliases" :key="al" class="alias-chip shape-pill">{{ al }}</span>
          </div>
        </div>
      </div>

      <div class="head-actions">
        <button type="button" class="flat-btn primary" @click="openAddDoseTab(drug.drug_id)">
          <VlIcon name="plus" :size="13" />
          <span>{{ t.drugDetail.recordBtn }}</span>
        </button>
        <template v-if="drug.source === 'custom'">
          <button type="button" class="flat-btn secondary" @click="openCustomDrugTab(drug)">
            <VlIcon name="edit" :size="13" />
            <span>{{ t.drugDetail.editBtn }}</span>
          </button>
          <button type="button" class="flat-btn danger" @click="handleDelete">
            <VlIcon name="trash" :size="13" />
            <span>{{ confirmDel ? t.drugDetail.confirmDelete : t.drugDetail.deleteBtn }}</span>
          </button>
        </template>
      </div>
    </div>

    <div class="detail-grid">
      <section class="info-block shape-rect">
        <div class="block-head">{{ t.drugDetail.basicSection }}</div>
        <div class="kv-table">
          <div class="kv-row"><span>{{ t.drugDetail.idKey }}</span><code class="mono">{{ drug.drug_id }}</code></div>
          <div class="kv-row"><span>{{ t.drugDetail.doseUnitKey }}</span><strong>{{ drug.dose_unit }}</strong></div>
          <div class="kv-row"><span>{{ t.drugDetail.concUnitKey }}</span><strong>{{ drug.display_unit || 'mg/L' }}</strong></div>
          <div v-if="drug.molecular_weight" class="kv-row"><span>{{ t.drugDetail.mwKey }}</span><strong class="mono">{{ drug.molecular_weight.toFixed(2) }} g/mol</strong></div>
          <div class="kv-row"><span>{{ t.drugDetail.routesKey }}</span><strong>{{ drug.routes.map(r => `${getLocalizedRouteLabel(r.route, locale)} (${r.unit})`).join(' / ') }}</strong></div>
          <div class="kv-row"><span>{{ t.drugDetail.depotKey }}</span><strong>{{ drug.depot_model ? t.drugDetail.yes : t.drugDetail.no }}</strong></div>
        </div>
      </section>

      <section class="info-block shape-rect">
        <div class="block-head">{{ t.drugDetail.pkSection }}</div>
        <div class="kv-table">
          <div v-for="(v, k) in drug.parameters" :key="k" class="kv-row">
            <span>{{ t.drugDetail.params[String(k)] || k }}</span>
            <strong class="mono">{{ typeof v === 'number' ? Number(v.toPrecision(4)) : v }}</strong>
          </div>
        </div>
      </section>
    </div>

    <section v-if="drug.route_params && Object.keys(drug.route_params).length" class="info-block shape-rect">
      <div class="block-head">{{ t.drugDetail.routePkSection }}</div>
      <div class="route-grid">
        <div v-for="(rp, rk) in drug.route_params" :key="rk" class="route-card shape-rect">
          <div class="route-name">{{ getLocalizedRouteLabel(String(rk), locale) }}</div>
          <div v-for="(rv, pk) in rp" :key="pk" class="kv-row compact">
            <span>{{ t.drugDetail.params[String(pk)] || pk }}</span>
            <strong class="mono">{{ Number(rv.toPrecision(4)) }}</strong>
          </div>
        </div>
      </div>
    </section>

    <section v-if="drug.duration_phases && Object.keys(drug.duration_phases).length" class="info-block shape-rect">
      <div class="block-head">{{ t.drugDetail.durationSection }}</div>
      <div class="route-grid">
        <div v-for="(dp, rk) in drug.duration_phases" :key="rk" class="route-card shape-rect">
          <div class="route-name">{{ getLocalizedRouteLabel(String(rk), locale) }}</div>
          <div v-if="dp.onset_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phaseOnset }}</span><strong class="mono">{{ formatPhaseH(dp.onset_h) }}</strong></div>
          <div v-if="dp.comeup_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phaseComeup }}</span><strong class="mono">{{ formatPhaseH(dp.comeup_h) }}</strong></div>
          <div v-if="dp.peak_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phasePeak }}</span><strong class="mono">{{ formatPhaseH(dp.peak_h) }}</strong></div>
          <div v-if="dp.offset_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phaseOffset }}</span><strong class="mono">{{ formatPhaseH(dp.offset_h) }}</strong></div>
          <div v-if="dp.after_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phaseAfter }}</span><strong class="mono">{{ formatPhaseH(dp.after_h) }}</strong></div>
          <div v-if="dp.total_h !== undefined" class="kv-row compact"><span>{{ t.drugDetail.phaseTotal }}</span><strong class="mono">{{ formatPhaseH(dp.total_h) }}</strong></div>
        </div>
      </div>
    </section>

    <section class="source-footer shape-rect">
      <div class="source-text">
        <strong>{{ t.drugDetail.sourceTitle }}</strong>
        <span v-if="drug.source === 'hrt'">{{ t.drugDetail.sourceHrt }}</span>
        <span v-else-if="drug.source === 'journal'">{{ t.drugDetail.sourceJournal }}</span>
        <span v-else>{{ isEffectJournalDrug(drug) ? t.drugDetail.sourceCustomWithEffect : t.drugDetail.sourceCustomPkOnly }}</span>
      </div>
      <button type="button" class="flat-btn" @click="openCreditsTab">
        <VlIcon name="book" :size="12" />
        <span>{{ t.drugDetail.creditsBtn }}</span>
      </button>
    </section>
  </div>

  <div v-else class="detail-missing">{{ t.drugDetail.missing }}</div>
</template>

<style scoped>
.detail-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 2px solid var(--accent-secondary);
  flex-wrap: wrap;
}

.head-left {
  display: flex;
  align-items: stretch;
  gap: 10px;
}

.head-bar {
  width: 5px;
  background-color: var(--accent-secondary);
}

.head-name {
  margin: 0 0 6px 0;
  font-size: 18px;
  font-weight: 800;
  color: var(--text-primary);
}

.head-zh {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-secondary);
}

.alias-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}

.alias-chip {
  font-size: var(--ui-font-xs);
  padding: 1px 8px;
  background-color: var(--bg-activity);
  color: var(--text-muted);
}

.head-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 9px;
}

.badge.primary {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.badge.secondary {
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.badge.neutral {
  background-color: var(--bg-chip);
  color: var(--text-secondary);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
}

.info-block {
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
}

.block-head {
  padding: 8px 12px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  background-color: var(--bg-activity);
  color: var(--text-primary);
  letter-spacing: 0.04em;
}

.kv-table {
  padding: 6px 12px;
}

.kv-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  font-size: var(--ui-font-md);
  color: var(--text-secondary);
  border-bottom: 1px solid var(--divider-hairline);
}

.kv-row:last-child {
  border-bottom: none;
}

.kv-row strong {
  color: var(--text-primary);
}

.kv-row.compact {
  padding: 4px 0;
  font-size: var(--ui-font-sm);
}

.mono {
  font-family: 'Cascadia Code', 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
}

.route-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
  padding: 12px;
}

.route-card {
  padding: 10px 12px;
  background-color: var(--bg-base);
  border-left: 3px solid var(--accent-primary);
}

.route-name {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--accent-primary-text);
  margin-bottom: 6px;
}

.detail-missing {
  padding: 40px;
  text-align: center;
  color: var(--text-muted);
}

.source-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-primary);
  flex-wrap: wrap;
}

.source-text {
  font-size: var(--ui-font-xs);
  line-height: 1.55;
  color: var(--text-secondary);
  flex: 1;
  min-width: 200px;
}

.source-text strong {
  color: var(--text-primary);
}
</style>
