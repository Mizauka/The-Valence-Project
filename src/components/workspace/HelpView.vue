<script setup lang="ts">
import { ref, computed } from 'vue'
import { VlInput, VlScrollArea, VlSegmentedControl, VlSelect, type SegmentOption } from '@valance-ui/vue'
import {
  DDI_CLASSES,
  DDI_INTERACTIONS,
  evaluateActiveInteractions,
  lookupClassInteraction,
  type DdiClassId,
  type DdiSeverity,
} from '../../engine'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    inSidebar?: boolean
  }>(),
  {
    inSidebar: false,
  },
)

const { locale } = useTvpI18n()
const { doses } = useDoseHistory()
const { allDrugs } = useDrugLibrary()

const isEn = computed(() => locale.value === 'en')

type SeverityFilter = 'all' | DdiSeverity
const severityFilter = ref<SeverityFilter>('all')
const searchText = ref('')
const checkClassA = ref<DdiClassId>('dxm')
const checkClassB = ref<DdiClassId>('benzodiazepine')

const severityOptions = computed<SegmentOption<SeverityFilter>[]>(() => [
  { value: 'all', label: isEn.value ? 'All' : '全部' },
  { value: 'danger', label: isEn.value ? 'Danger' : '危险' },
  { value: 'unsafe', label: isEn.value ? 'Unsafe' : '不安全' },
  { value: 'caution', label: isEn.value ? 'Caution' : '谨慎' },
  { value: 'synergy', label: isEn.value ? 'Synergy' : '增效' },
])

const classMap = new Map(DDI_CLASSES.map(c => [c.id, c]))

function classLabel(id: DdiClassId): string {
  const info = classMap.get(id)
  if (!info) return id
  return isEn.value ? info.en : info.zh
}

function severityLabel(sev: DdiSeverity): string {
  if (isEn.value) {
    switch (sev) {
      case 'danger': return 'Danger'
      case 'unsafe': return 'Unsafe'
      case 'caution': return 'Caution'
      case 'synergy': return 'Synergy'
      case 'low_risk': return 'Low Risk'
    }
  }
  switch (sev) {
    case 'danger': return '危险'
    case 'unsafe': return '不安全'
    case 'caution': return '谨慎'
    case 'synergy': return '增效'
    case 'low_risk': return '低风险'
  }
}

const classSelectOptions = computed(() =>
  DDI_CLASSES.map(c => ({
    value: c.id,
    label: isEn.value ? c.en : c.zh,
  })),
)

const pairResult = computed(() => {
  if (checkClassA.value === checkClassB.value) {
    return { sameClass: true, interaction: null }
  }
  return {
    sameClass: false,
    interaction: lookupClassInteraction(checkClassA.value, checkClassB.value),
  }
})

const activeWarnings = computed(() => {
  const drugMap = new Map(allDrugs.value.map(d => [d.drug_id, d]))
  return evaluateActiveInteractions(
    doses.value.map(d => ({
      dose_id: d.dose_id,
      drug_id: d.drug_id,
      dose_amount: d.dose_amount,
      timestamp: d.time_h,
      route: d.route_of_administration,
      input_unit: d.display_unit,
    })),
    id => drugMap.get(id),
    Date.now() / 3_600_000,
    24,
  )
})

const filteredInteractions = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  return DDI_INTERACTIONS.filter(item => {
    if (severityFilter.value !== 'all' && item.severity !== severityFilter.value) return false
    if (!q) return true
    const ca = classMap.get(item.a)
    const cb = classMap.get(item.b)
    return [ca?.zh, ca?.en, ca?.examples, cb?.zh, cb?.en, cb?.examples, item.zhSummary, item.enSummary]
      .join(' ')
      .toLowerCase()
      .includes(q)
  })
})
</script>

<template>
  <div class="help-shell shape-rect" :class="{ 'is-sidebar-shell': inSidebar }">
    <div v-if="inSidebar" class="panel-header shape-rect">
      <span class="panel-title">{{ isEn ? 'Help & DDI' : '帮助与相互作用' }}</span>
      <span class="panel-badge shape-pill">DDI</span>
    </div>

    <component :is="inSidebar ? VlScrollArea : 'div'" :class="inSidebar ? 'pane-scroll' : 'help-plain-host'">
      <div class="help-view" :class="{ 'in-sidebar': inSidebar }">
    <!-- Active 24h DDI Warnings -->
    <section v-if="activeWarnings.length > 0" class="help-section">
      <div class="sec-head">
        <span class="sec-bar danger shape-rect" />
        <h3 class="sec-title">
          {{ isEn ? `Active Alerts (${activeWarnings.length})` : `24h 联用预警 (${activeWarnings.length})` }}
        </h3>
      </div>

      <div class="ddi-list">
        <article
          v-for="w in activeWarnings"
          :key="w.id"
          class="ddi-card shape-rect"
          :data-sev="w.severity"
        >
          <div class="ddi-head">
            <strong class="ddi-pair">{{ w.drugAName }} + {{ w.drugBName }}</strong>
            <span class="sev-pill shape-pill" :data-sev="w.severity">{{ severityLabel(w.severity) }}</span>
          </div>
          <p class="ddi-desc">{{ isEn ? w.enSummary : w.zhSummary }}</p>
        </article>
      </div>
    </section>

    <!-- Quick Pairwise Checker -->
    <section class="help-section checker-box shape-rect">
      <div class="sec-head">
        <span class="sec-bar primary shape-rect" />
        <h3 class="sec-title">{{ isEn ? 'Interaction Check' : '联用查询' }}</h3>
      </div>

      <div class="checker-grid">
        <VlSelect
          :model-value="checkClassA"
          :options="classSelectOptions"
          @update:model-value="(v) => (checkClassA = v as DdiClassId)"
        />
        <span class="checker-plus">+</span>
        <VlSelect
          :model-value="checkClassB"
          :options="classSelectOptions"
          @update:model-value="(v) => (checkClassB = v as DdiClassId)"
        />
      </div>

      <div v-if="pairResult.sameClass" class="checker-result shape-rect" data-sev="caution">
        <div class="ddi-head">
          <strong class="ddi-pair">{{ classLabel(checkClassA) }}</strong>
          <span class="sev-pill shape-pill" data-sev="caution">{{ isEn ? 'Same Class' : '同类叠加' }}</span>
        </div>
      </div>

      <div
        v-else-if="pairResult.interaction"
        class="checker-result shape-rect"
        :data-sev="pairResult.interaction.severity"
      >
        <div class="ddi-head">
          <strong class="ddi-pair">{{ classLabel(pairResult.interaction.a) }} + {{ classLabel(pairResult.interaction.b) }}</strong>
          <span class="sev-pill shape-pill" :data-sev="pairResult.interaction.severity">
            {{ severityLabel(pairResult.interaction.severity) }}
          </span>
        </div>
        <p class="ddi-desc">{{ isEn ? pairResult.interaction.enSummary : pairResult.interaction.zhSummary }}</p>
      </div>

      <div v-else class="checker-result shape-rect" data-sev="low_risk">
        <div class="ddi-head">
          <strong class="ddi-pair">{{ classLabel(checkClassA) }} + {{ classLabel(checkClassB) }}</strong>
          <span class="sev-pill shape-pill" data-sev="low_risk">{{ isEn ? 'No Major Alert' : '无高危记录' }}</span>
        </div>
      </div>
    </section>

    <!-- Full Interaction List -->
    <section class="help-section">
      <div class="sec-head">
        <span class="sec-bar secondary shape-rect" />
        <h3 class="sec-title">
          {{ isEn ? `Interactions (${filteredInteractions.length})` : `相互作用清单 (${filteredInteractions.length})` }}
        </h3>
      </div>

      <div class="filter-controls">
        <VlInput
          v-model="searchText"
          shape="pill"
          prefix-icon="search"
          clearable
          :placeholder="isEn ? 'Search class or risk...' : '搜索物质类别或风险...'"
        />

        <VlSegmentedControl
          v-model="severityFilter"
          :options="severityOptions"
          size="md"
          surface="activity"
          full-width
        />
      </div>

      <div class="ddi-list">
        <article
          v-for="item in filteredInteractions"
          :key="`${item.a}-${item.b}`"
          class="ddi-card shape-rect"
          :data-sev="item.severity"
        >
          <div class="ddi-head">
            <strong class="ddi-pair">{{ classLabel(item.a) }} + {{ classLabel(item.b) }}</strong>
            <span class="sev-pill shape-pill" :data-sev="item.severity">{{ severityLabel(item.severity) }}</span>
          </div>
          <p class="ddi-desc">{{ isEn ? item.enSummary : item.zhSummary }}</p>
        </article>
      </div>
    </section>
      </div>
    </component>
  </div>
</template>

<style scoped>
.help-shell.is-sidebar-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  overflow: hidden;
}

.panel-header {
  height: 40px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--divider-hairline);
  flex-shrink: 0;
}

.panel-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.panel-badge {
  font-size: 10px;
  font-weight: 800;
  padding: 2px 7px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.pane-scroll {
  flex: 1;
  min-height: 0;
}

.help-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.help-view.in-sidebar {
  padding: 10px 12px 16px 12px;
}

.help-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.checker-box {
  padding: 10px 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
}

.sec-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sec-bar {
  width: 4px;
  height: 14px;
  flex-shrink: 0;
}

.sec-bar.primary { background-color: var(--accent-primary); }
.sec-bar.secondary { background-color: var(--accent-secondary); }
.sec-bar.danger { background-color: #DC2626; }

.sec-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.checker-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
}

.checker-plus {
  font-size: 14px;
  font-weight: 800;
  color: var(--text-muted);
}

@media (max-width: 520px) {
  .checker-grid {
    grid-template-columns: 1fr;
  }
  .checker-plus {
    display: none;
  }
}

.filter-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ddi-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.ddi-card,
.checker-result {
  padding: 9px 11px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  border-left: 4px solid var(--divider-strong);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.checker-result {
  background-color: var(--bg-activity);
}

.ddi-card[data-sev='danger'],
.checker-result[data-sev='danger'] { border-left-color: #DC2626; }

.ddi-card[data-sev='unsafe'],
.checker-result[data-sev='unsafe'] { border-left-color: #EA580C; }

.ddi-card[data-sev='caution'],
.checker-result[data-sev='caution'] { border-left-color: #D97706; }

.ddi-card[data-sev='synergy'],
.checker-result[data-sev='synergy'] { border-left-color: #0284C7; }

.ddi-card[data-sev='low_risk'],
.checker-result[data-sev='low_risk'] { border-left-color: #16A34A; }

.ddi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ddi-pair {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.sev-pill {
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 8px;
  white-space: nowrap;
}

.sev-pill[data-sev='danger'] { background-color: rgba(220, 38, 38, 0.14); color: #DC2626; }
.sev-pill[data-sev='unsafe'] { background-color: rgba(234, 88, 12, 0.14); color: #EA580C; }
.sev-pill[data-sev='caution'] { background-color: rgba(217, 119, 6, 0.14); color: #D97706; }
.sev-pill[data-sev='synergy'] { background-color: rgba(2, 132, 199, 0.14); color: #0284C7; }
.sev-pill[data-sev='low_risk'] { background-color: rgba(22, 163, 74, 0.14); color: #16A34A; }

.ddi-desc {
  font-size: var(--ui-font-xs);
  line-height: 1.5;
  color: var(--text-secondary);
}
</style>
