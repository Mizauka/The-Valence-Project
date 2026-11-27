<script setup lang="ts">
import { computed, ref } from 'vue'
import { VlIcon } from '@valance-ui/vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { formatRouteLabel, isEffectJournalDrug } from '../../engine'

const props = defineProps<{
  drugId: string
}>()

const { allDrugs, removeDrug } = useDrugLibrary()
const { openAddDoseTab, openCustomDrugTab, openCreditsTab, closeTab } = useWorkbench()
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
  oral_k2: 'E1-S 转化/水解速率 (h⁻¹)',
  oral_ke: '口服清除速率 (h⁻¹)',
  oral_bioavailability: '口服生物利用度',
  alpha: '分布速率 α (h⁻¹)',
  beta: '终末消除速率 β (h⁻¹)',
  w_fast: '双指数快相权重 w_fast',
  w_slow: '双指数慢相权重 w_slow',
  sublingual_dual: '舌下双路径开关',
  sl_ka: '舌下黏膜吸收速率 (h⁻¹)',
  sl_k_elim: '舌下速通清除率 (h⁻¹)',
  sl_theta_quick: '舌下 θ (2m)',
  sl_theta_casual: '舌下 θ (5m)',
  sl_theta_standard: '舌下 θ (10m)',
  sl_theta_strict: '舌下 θ (15m)',
  gel_arm: '手臂凝胶生物利用度',
  gel_thigh: '大腿凝胶生物利用度',
  gel_scrotal: '阴囊凝胶生物利用度',
  zero_order_patch: '零级贴片/埋植开关',
  patch_k1: '一级贴片透皮速率 (h⁻¹)',
  default_wear_h: '默认佩戴时长 (h)',
  default_rate_mg_h: '默认埋植释放速率 (mg/h)',
  sc_k1_scale: '皮下注射释放缩放',
  iv_bolus: '静脉推注瞬时给药',
  widmark_r: 'Widmark 分布因子 r (L/kg)',
  widmark_vmax_mg_dl_h: '零级消除 Vmax (mg/dL/h)',
  widmark_km_mg_dl: '米氏常数 Km (mg/dL)',
  common_dose_mg: '常规参考剂量 (mg)',
  density_g_per_ml: '液体密度 (g/mL)',
}

function formatPhaseH(h?: number): string {
  if (h === undefined || !Number.isFinite(h)) return '—'
  if (h < 1 / 60) return `${Math.round(h * 3600)} s`
  if (h < 1) return `${Math.round(h * 60)} min`
  return `${Number(h.toPrecision(3))} h`
}

const modelLabel = computed(() => {
  switch (drug.value?.model_type) {
    case 'one_compartment': return '一室模型 (Bateman)'
    case 'two_compartment': return '二室精确特征根模型'
    case 'multi_compartment': return '三室双相储库级联模型'
    case 'bi_exponential': return '双指数 Bateman 模型'
    case 'zero_order_patch': return '零级缓释贴片/埋植模型'
    case 'widmark_bac': return 'Widmark 米氏饱和代谢模型'
    case 'tracked_only': return '仅记录追踪（无 PK 曲线）'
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
          <h2 class="head-name">
            {{ drug.zh_name || drug.name }}
            <span v-if="drug.zh_name && drug.zh_name !== drug.name" class="head-zh">· {{ drug.name }}</span>
          </h2>
          <div class="head-badges">
            <span class="badge primary shape-pill">{{ drug.source.toUpperCase() }}</span>
            <span v-if="drug.group_id" class="badge secondary shape-pill">分组 {{ drug.group_id }}</span>
            <span v-if="drug.category" class="badge neutral shape-pill">{{ drug.category }}</span>
            <span
              v-for="t in (drug.tags ?? [])"
              :key="t"
              class="badge secondary shape-pill"
            >
              #{{ t }}
            </span>
            <span v-if="isEffectJournalDrug(drug)" class="badge secondary shape-pill">含主观药效曲线</span>
            <span class="badge neutral shape-pill">{{ modelLabel }}</span>
            <span v-if="drug.allometric_weight" class="badge neutral shape-pill">异速体重缩放</span>
            <span v-if="drug.estimated_pk" class="badge neutral shape-pill">分类估算参数</span>
          </div>
          <div v-if="drug.aliases?.length" class="alias-row">
            <span v-for="al in drug.aliases" :key="al" class="alias-chip shape-pill">{{ al }}</span>
          </div>
        </div>
      </div>

      <div class="head-actions">
        <button type="button" class="flat-btn primary" @click="openAddDoseTab(drug.drug_id)">
          <VlIcon name="plus" :size="13" />
          <span>记录此药物</span>
        </button>
        <template v-if="drug.source === 'custom'">
          <button type="button" class="flat-btn secondary" @click="openCustomDrugTab(drug)">
            <VlIcon name="edit" :size="13" />
            <span>编辑</span>
          </button>
          <button type="button" class="flat-btn danger" @click="handleDelete">
            <VlIcon name="trash" :size="13" />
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

    <section v-if="drug.duration_phases && Object.keys(drug.duration_phases).length" class="info-block shape-rect">
      <div class="block-head">药效时间轴 (Duration Phases)</div>
      <div class="route-grid">
        <div v-for="(dp, rk) in drug.duration_phases" :key="rk" class="route-card shape-rect">
          <div class="route-name">{{ formatRouteLabel(String(rk)) }}</div>
          <div v-if="dp.onset_h !== undefined" class="kv-row compact"><span>起效 Onset</span><strong class="mono">{{ formatPhaseH(dp.onset_h) }}</strong></div>
          <div v-if="dp.comeup_h !== undefined" class="kv-row compact"><span>上升 Comeup</span><strong class="mono">{{ formatPhaseH(dp.comeup_h) }}</strong></div>
          <div v-if="dp.peak_h !== undefined" class="kv-row compact"><span>峰值 Peak</span><strong class="mono">{{ formatPhaseH(dp.peak_h) }}</strong></div>
          <div v-if="dp.offset_h !== undefined" class="kv-row compact"><span>消退 Offset</span><strong class="mono">{{ formatPhaseH(dp.offset_h) }}</strong></div>
          <div v-if="dp.after_h !== undefined" class="kv-row compact"><span>余效 After</span><strong class="mono">{{ formatPhaseH(dp.after_h) }}</strong></div>
          <div v-if="dp.total_h !== undefined" class="kv-row compact"><span>总时长 Total</span><strong class="mono">{{ formatPhaseH(dp.total_h) }}</strong></div>
        </div>
      </div>
    </section>

    <section class="source-footer shape-rect">
      <div class="source-text">
        <strong>数据来源与模型参考：</strong>
        <span v-if="drug.source === 'hrt'">
          参考 hrt.mahiro.uk 与 Transfeminine Science 药代动力学公开模型参数。
        </span>
        <span v-else-if="drug.source === 'journal'">
          参考 Oyama Journal (journal.mahiro.uk) 收录条目及 PsychonautWiki / TripSit / Wikipedia / Wikidata 上游公开药理数据；服用后将同时展示血药浓度代谢 (PK) 曲线与主观药效感知曲线。
        </span>
        <span v-else>
          用户自定义物质参数；{{ isEffectJournalDrug(drug) ? '已标注 journal 标签，服用后将同时展示血药浓度代谢曲线与主观药效感知曲线。' : '服用后绘制药代血药浓度曲线。' }}
        </span>
      </div>
      <button type="button" class="flat-btn" @click="openCreditsTab">
        <VlIcon name="book" :size="12" />
        <span>鸣谢与引用</span>
      </button>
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
