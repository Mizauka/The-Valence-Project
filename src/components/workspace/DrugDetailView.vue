<script setup lang="ts">
import { computed, ref } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { formatRouteLabel } from '../../engine'

const props = defineProps<{
  drugId: string
}>()

const { allDrugs, removeDrug } = useDrugLibrary()
const { openAddDoseTab, openCustomDrugTab, closeTab } = useWorkbench()
const toast = useToast()

const confirmDel = ref(false)
const drug = computed(() => allDrugs.value.find(d => d.drug_id === props.drugId) ?? null)

const PARAM_LABELS: Record<string, string> = {
  half_life: '半衰期 (h)',
  volume_of_distribution: '分布容积 Vd (L/kg)',
  ka: '吸收速率常数 ka (h⁻¹)',
  bioavailability: '生物利用度 F',
  k_clear: '清除速率常数 ke (h⁻¹)',
  k12: '中心→外周 k12 (h⁻¹)',
  k21: '外周→中心 k21 (h⁻¹)',
  equivalence_factor: '摩尔等效因子',
  frac_fast: '快速储库比例',
  k1_fast: '快释放速率 k1_fast (h⁻¹)',
  k1_slow: '慢释放速率 k1_slow (h⁻¹)',
  hydrolysis_k2: '酯水解速率 k2 (h⁻¹)',
  formation_frac: '形成分数',
  depot_clearance: '储库清除率 k3 (h⁻¹)',
  oral_ka: '口服吸收速率 (h⁻¹)',
  oral_ke: '口服清除速率 (h⁻¹)',
  oral_bioavailability: '口服生物利用度',
  density_g_per_ml: '液体密度 (g/mL)',
}

const modelLabel = computed(() => {
  switch (drug.value?.model_type) {
    case 'one_compartment': return '一室模型 (Bateman)'
    case 'two_compartment': return '二室精确特征根模型'
    case 'multi_compartment': return '三室双相储库级联模型'
    default: return drug.value?.model_type ?? ''
  }
})

async function handleDelete() {
  if (!drug.value || drug.value.source !== 'custom') return
  if (!confirmDel.value) {
    confirmDel.value = true
    return
  }
  const id = drug.value.drug_id
  const name = drug.value.name
  await removeDrug(id)
  closeTab(`drug:${id}`)
  toast.success(`已删除自定义物质「${name}」`)
}
</script>

<template>
  <div v-if="drug" class="detail-view">
    <div class="detail-head shape-rect">
      <div class="head-left">
        <span class="head-bar shape-rect" />
        <div>
          <h2 class="head-name">{{ drug.name }}</h2>
          <div class="head-badges">
            <span class="badge primary shape-pill">{{ drug.source.toUpperCase() }}</span>
            <span v-if="drug.group_id" class="badge secondary shape-pill">分组 {{ drug.group_id }}</span>
            <span class="badge neutral shape-pill">{{ modelLabel }}</span>
          </div>
        </div>
      </div>

      <div class="head-actions">
        <button type="button" class="flat-btn primary" @click="openAddDoseTab(drug.drug_id)">
          <IconGlyph name="plus" :size="13" />
          <span>记录此药物</span>
        </button>
        <template v-if="drug.source === 'custom'">
          <button type="button" class="flat-btn secondary" @click="openCustomDrugTab(drug)">
            <IconGlyph name="edit" :size="13" />
            <span>编辑</span>
          </button>
          <button type="button" class="flat-btn danger" @click="handleDelete">
            <IconGlyph name="trash" :size="13" />
            <span>{{ confirmDel ? '确认删除' : '删除' }}</span>
          </button>
        </template>
      </div>
    </div>

    <div class="detail-grid">
      <section class="info-block shape-rect">
        <div class="block-head">基础属性</div>
        <div class="kv-table">
          <div class="kv-row"><span>唯一标识</span><code class="mono">{{ drug.drug_id }}</code></div>
          <div class="kv-row"><span>默认剂量单位</span><strong>{{ drug.dose_unit }}</strong></div>
          <div class="kv-row"><span>浓度显示单位</span><strong>{{ drug.display_unit || 'mg/L' }}</strong></div>
          <div v-if="drug.molecular_weight" class="kv-row"><span>分子量</span><strong class="mono">{{ drug.molecular_weight.toFixed(2) }} g/mol</strong></div>
          <div class="kv-row"><span>支持途径</span><strong>{{ drug.routes.map(r => `${formatRouteLabel(r.route)} (${r.unit})`).join(' / ') }}</strong></div>
          <div class="kv-row"><span>前药储库模型</span><strong>{{ drug.depot_model ? '是' : '否' }}</strong></div>
        </div>
      </section>

      <section class="info-block shape-rect">
        <div class="block-head">药代动力学参数</div>
        <div class="kv-table">
          <div v-for="(v, k) in drug.parameters" :key="k" class="kv-row">
            <span>{{ PARAM_LABELS[String(k)] || k }}</span>
            <strong class="mono">{{ typeof v === 'number' ? Number(v.toPrecision(4)) : v }}</strong>
          </div>
        </div>
      </section>
    </div>

    <section v-if="drug.route_params && Object.keys(drug.route_params).length" class="info-block shape-rect">
      <div class="block-head">分途径独立 PK 参数</div>
      <div class="route-grid">
        <div v-for="(rp, rk) in drug.route_params" :key="rk" class="route-card shape-rect">
          <div class="route-name">{{ formatRouteLabel(String(rk)) }}</div>
          <div v-for="(rv, pk) in rp" :key="pk" class="kv-row compact">
            <span>{{ PARAM_LABELS[String(pk)] || pk }}</span>
            <strong class="mono">{{ Number(rv.toPrecision(4)) }}</strong>
          </div>
        </div>
      </div>
    </section>
  </div>

  <div v-else class="detail-missing">未找到该物质记录</div>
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
</style>
