<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlIcon, VlSelect } from '@valance-ui/vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import {
  doseToMg,
  hasJournalTag,
  mgToDoseUnit,
  type DurationPhase,
  type ModelType,
} from '../../engine'
import { getWeightSync } from '../../services/engineStore'

withDefaults(
  defineProps<{
    inSheet?: boolean
  }>(),
  {
    inSheet: false,
  },
)

const { createDrug } = useDrugLibrary()
const { editingCustomDrug, openDrugDetailTab, closeTab } = useWorkbench()
const toast = useToast()

const name = ref('')
const modelType = ref<ModelType>('one_compartment')
const groupId = ref('')
const doseUnit = ref('mg')
const displayUnit = ref('ng/mL')
const route = ref('oral')
const molecularWeight = ref('')
const halfLife = ref('6')
const vd = ref('1.5')
const ka = ref('1.0')
const bioavailability = ref('0.8')
const k12 = ref('0.1')
const k21 = ref('0.04')
const journalTagEnabled = ref(false)
const extraTagsText = ref('')
const commonDoseDisplay = ref('')
const phaseOnsetH = ref('')
const phaseComeupH = ref('')
const phasePeakH = ref('')
const phaseOffsetH = ref('')

watch(
  editingCustomDrug,
  (d) => {
    if (d) {
      name.value = d.name
      modelType.value = d.model_type
      groupId.value = d.group_id
      doseUnit.value = d.dose_unit || 'mg'
      displayUnit.value = d.display_unit || 'ng/mL'
      route.value = d.routes[0]?.route || 'oral'
      molecularWeight.value = d.molecular_weight ? String(d.molecular_weight) : ''
      halfLife.value = String(d.parameters.half_life ?? 6)
      vd.value = String(d.parameters.volume_of_distribution ?? 1.5)
      ka.value = String(d.parameters.ka ?? 1.0)
      bioavailability.value = String(d.parameters.bioavailability ?? 0.8)
      k12.value = String(d.parameters.k12 ?? 0.1)
      k21.value = String(d.parameters.k21 ?? 0.04)

      journalTagEnabled.value = hasJournalTag(d)
      extraTagsText.value = (d.tags ?? []).filter(t => t.trim().toLowerCase() !== 'journal').join(', ')
      const cdMg = d.parameters.common_dose_mg
      commonDoseDisplay.value =
        cdMg && cdMg > 0 ? String(Number(mgToDoseUnit(cdMg, d.dose_unit || 'mg', 1, getWeightSync()).toFixed(4))) : ''
      const ph = d.duration_phases ? Object.values(d.duration_phases)[0] : undefined
      phaseOnsetH.value = ph?.onset_h !== undefined ? String(ph.onset_h) : ''
      phaseComeupH.value = ph?.comeup_h !== undefined ? String(ph.comeup_h) : ''
      phasePeakH.value = ph?.peak_h !== undefined ? String(ph.peak_h) : ''
      phaseOffsetH.value = ph?.offset_h !== undefined ? String(ph.offset_h) : ''
    } else {
      name.value = ''
      modelType.value = 'one_compartment'
      groupId.value = ''
      doseUnit.value = 'mg'
      displayUnit.value = 'ng/mL'
      route.value = 'oral'
      molecularWeight.value = ''
      halfLife.value = '6'
      vd.value = '1.5'
      ka.value = '1.0'
      bioavailability.value = '0.8'
      k12.value = '0.1'
      k21.value = '0.04'
      journalTagEnabled.value = false
      extraTagsText.value = ''
      commonDoseDisplay.value = ''
      phaseOnsetH.value = ''
      phaseComeupH.value = ''
      phasePeakH.value = ''
      phaseOffsetH.value = ''
    }
  },
  { immediate: true },
)

const canSave = computed(() => {
  const hl = parseFloat(halfLife.value)
  const v = parseFloat(vd.value)
  const k = parseFloat(ka.value)
  const f = parseFloat(bioavailability.value)
  return (
    name.value.trim().length > 0 &&
    Number.isFinite(hl) && hl > 0 &&
    Number.isFinite(v) && v > 0 &&
    Number.isFinite(k) && k > 0 &&
    Number.isFinite(f) && f > 0 && f <= 1
  )
})

async function handleSave() {
  if (!canSave.value) return
  const hl = parseFloat(halfLife.value)
  const slug = name.value.trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_')
  const drugId = editingCustomDrug.value?.drug_id || `custom_${slug}_${Date.now().toString(36)}`
  const params: Record<string, number> = {
    half_life: hl,
    volume_of_distribution: parseFloat(vd.value),
    ka: parseFloat(ka.value),
    bioavailability: parseFloat(bioavailability.value),
    k_clear: Number((Math.LN2 / hl).toFixed(4)),
  }
  if (modelType.value === 'two_compartment') {
    params.k12 = parseFloat(k12.value) || 0.1
    params.k21 = parseFloat(k21.value) || 0.04
  }
  const commonVal = parseFloat(commonDoseDisplay.value)
  if (Number.isFinite(commonVal) && commonVal > 0) {
    params.common_dose_mg = doseToMg(commonVal, doseUnit.value, 1, getWeightSync())
  }

  const tags: string[] = []
  if (journalTagEnabled.value) tags.push('journal')
  for (const raw of extraTagsText.value.split(/[,，\s]+/)) {
    const t = raw.trim()
    if (t && !tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t)
  }

  const phase: DurationPhase = {}
  const pOn = parseFloat(phaseOnsetH.value)
  const pCu = parseFloat(phaseComeupH.value)
  const pPk = parseFloat(phasePeakH.value)
  const pOf = parseFloat(phaseOffsetH.value)
  if (Number.isFinite(pOn) && pOn >= 0) phase.onset_h = pOn
  if (Number.isFinite(pCu) && pCu >= 0) phase.comeup_h = pCu
  if (Number.isFinite(pPk) && pPk > 0) phase.peak_h = pPk
  if (Number.isFinite(pOf) && pOf > 0) phase.offset_h = pOf
  const hasManualPhase = Object.keys(phase).length > 0

  const saved = await createDrug({
    drug_id: drugId,
    name: name.value.trim(),
    ...(tags.length ? { tags } : {}),
    model_type: modelType.value,
    depot_model: false,
    group_id: groupId.value.trim(),
    dose_unit: doseUnit.value,
    display_unit: displayUnit.value,
    molecular_weight: parseFloat(molecularWeight.value) || 0,
    routes: [{ route: route.value, unit: doseUnit.value }],
    parameters: params,
    ...(hasManualPhase ? { duration_phases: { [route.value]: phase } } : {}),
  })

  toast.success(editingCustomDrug.value ? '已更新自定义物质' : '已创建自定义物质')
  closeTab('custom-drug')
  openDrugDetailTab(saved)
}
</script>

<template>
  <div class="custom-view">
    <div v-if="!inSheet" class="view-header shape-rect">
      <div class="view-title-group">
        <span class="view-accent shape-rect" />
        <h2 class="view-title">{{ editingCustomDrug ? '编辑自定义物质' : '新增自定义物质' }}</h2>
      </div>
      <div class="head-actions">
        <button type="button" class="flat-btn" @click="closeTab('custom-drug')">取消</button>
        <button type="button" class="flat-btn primary" :disabled="!canSave" @click="handleSave">
          <VlIcon name="check" :size="13" />
          <span>保存物质</span>
        </button>
      </div>
    </div>

    <div class="form-card shape-rect">
      <div class="flat-field">
        <label class="flat-label">物质名称</label>
        <div class="flat-input-box">
          <input
            type="text"
            class="flat-input"
            placeholder="例如：黄体酮 / Progesterone"
            :value="name"
            @input="name = ($event.target as HTMLInputElement).value"
          />
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">房室模型</label>
          <VlSelect
            v-model="modelType"
            :options="[
              { value: 'one_compartment', label: '一室模型 (Bateman)' },
              { value: 'two_compartment', label: '二室模型 (精确特征根)' },
            ]"
          />
        </div>

        <div class="flat-field">
          <label class="flat-label">默认给药途径</label>
          <VlSelect
            v-model="route"
            :options="[
              { value: 'oral', label: '口服' },
              { value: 'sublingual', label: '舌下' },
              { value: 'injection', label: '注射' },
              { value: 'gel', label: '凝胶' },
              { value: 'transdermal', label: '透皮' },
              { value: 'rectal', label: '直肠' },
            ]"
          />
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">剂量单位</label>
          <VlSelect
            v-model="doseUnit"
            :options="[
              { value: 'mg', label: 'mg' },
              { value: 'µg', label: 'µg' },
              { value: 'g', label: 'g' },
              { value: 'mL', label: 'mL' },
            ]"
          />
        </div>

        <div class="flat-field">
          <label class="flat-label">血药浓度单位</label>
          <VlSelect
            v-model="displayUnit"
            :options="[
              { value: 'pg/mL', label: 'pg/mL' },
              { value: 'ng/mL', label: 'ng/mL' },
              { value: 'µg/mL', label: 'µg/mL' },
              { value: 'mg/L', label: 'mg/L' },
            ]"
          />
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">半衰期 t½ (小时)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0.01" class="flat-input" :value="halfLife" @input="halfLife = ($event.target as HTMLInputElement).value" />
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">分布容积 Vd (L/kg)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0.01" class="flat-input" :value="vd" @input="vd = ($event.target as HTMLInputElement).value" />
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">吸收速率 ka (h⁻¹)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0.001" class="flat-input" :value="ka" @input="ka = ($event.target as HTMLInputElement).value" />
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">生物利用度 F (0–1)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0.001" max="1" class="flat-input" :value="bioavailability" @input="bioavailability = ($event.target as HTMLInputElement).value" />
          </div>
        </div>
      </div>

      <div v-if="modelType === 'two_compartment'" class="grid-2">
        <div class="flat-field">
          <label class="flat-label">k12 (h⁻¹)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0" class="flat-input" :value="k12" @input="k12 = ($event.target as HTMLInputElement).value" />
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">k21 (h⁻¹)</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0" class="flat-input" :value="k21" @input="k21 = ($event.target as HTMLInputElement).value" />
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">曲线分组（可选）</label>
          <div class="flat-input-box">
            <input type="text" class="flat-input" placeholder="如 E2（相同分组曲线叠加）" :value="groupId" @input="groupId = ($event.target as HTMLInputElement).value" />
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">分子量 g/mol（可选）</label>
          <div class="flat-input-box">
            <input type="number" step="any" min="0" class="flat-input" placeholder="用于 pmol/L 换算" :value="molecularWeight" @input="molecularWeight = ($event.target as HTMLInputElement).value" />
          </div>
        </div>
      </div>

      <!-- Journal Perceived-Effect Mode Tag & Optional Phase Timings -->
      <div class="journal-tag-box shape-rect">
        <div class="jtag-head">
          <div class="jtag-title-col">
            <strong class="jtag-title">物质标签与主观药效曲线</strong>
            <small class="jtag-desc">
              带有 <code class="mono">journal</code> 标签的自定义药物在摄入后除保留血药浓度代谢 (PK) 曲线外，还会额外绘制「主观药效感知曲线」。
            </small>
          </div>
          <button
            type="button"
            class="tag-toggle-pill shape-pill"
            :class="{ active: journalTagEnabled }"
            @click="journalTagEnabled = !journalTagEnabled"
          >
            <VlIcon :name="journalTagEnabled ? 'check' : 'tag'" :size="12" />
            <span>{{ journalTagEnabled ? '已标记 journal' : '添加 journal 标签' }}</span>
          </button>
        </div>

        <div class="grid-2">
          <div class="flat-field">
            <label class="flat-label">其他自定义标签（可选）</label>
            <div class="flat-input-box">
              <input
                type="text"
                class="flat-input"
                placeholder="如 镇静, 助眠（逗号分隔）"
                :value="extraTagsText"
                @input="extraTagsText = ($event.target as HTMLInputElement).value"
              />
            </div>
          </div>

          <div v-if="journalTagEnabled" class="flat-field">
            <label class="flat-label">常见单次参考剂量 ({{ doseUnit }}，可选)</label>
            <div class="flat-input-box">
              <input
                type="number"
                step="any"
                min="0"
                class="flat-input"
                placeholder="用于按剂量缩放药效峰值"
                :value="commonDoseDisplay"
                @input="commonDoseDisplay = ($event.target as HTMLInputElement).value"
              />
            </div>
          </div>
        </div>

        <div v-if="journalTagEnabled" class="phase-inputs-grid">
          <div class="flat-field">
            <label class="flat-label">起效前 (h)</label>
            <div class="flat-input-box">
              <input type="number" step="any" min="0" class="flat-input" placeholder="自动" :value="phaseOnsetH" @input="phaseOnsetH = ($event.target as HTMLInputElement).value" />
            </div>
          </div>
          <div class="flat-field">
            <label class="flat-label">上升期 (h)</label>
            <div class="flat-input-box">
              <input type="number" step="any" min="0" class="flat-input" placeholder="自动" :value="phaseComeupH" @input="phaseComeupH = ($event.target as HTMLInputElement).value" />
            </div>
          </div>
          <div class="flat-field">
            <label class="flat-label">峰值期 (h)</label>
            <div class="flat-input-box">
              <input type="number" step="any" min="0" class="flat-input" placeholder="自动" :value="phasePeakH" @input="phasePeakH = ($event.target as HTMLInputElement).value" />
            </div>
          </div>
          <div class="flat-field">
            <label class="flat-label">消退期 (h)</label>
            <div class="flat-input-box">
              <input type="number" step="any" min="0" class="flat-input" placeholder="自动" :value="phaseOffsetH" @input="phaseOffsetH = ($event.target as HTMLInputElement).value" />
            </div>
          </div>
        </div>
      </div>

      <div v-if="inSheet" class="sheet-actions">
        <button type="button" class="flat-btn" style="flex: 1" @click="closeTab('custom-drug')">取消</button>
        <button type="button" class="flat-btn primary" style="flex: 1.6" :disabled="!canSave" @click="handleSave">
          <VlIcon name="check" :size="13" />
          <span>保存物质</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 680px;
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
}

.head-actions,
.sheet-actions {
  display: flex;
  gap: 8px;
}

.sheet-actions {
  padding-top: 6px;
}

.form-card {
  padding: 16px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

@media (max-width: 520px) {
  .grid-2 {
    grid-template-columns: 1fr;
  }
}

.journal-tag-box {
  padding: 12px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-secondary);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jtag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.jtag-title-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 180px;
}

.jtag-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.jtag-desc {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  line-height: 1.5;
}

.tag-toggle-pill {
  height: 28px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  flex-shrink: 0;
  transition: background-color 0.18s var(--ease-nonlinear), color 0.18s var(--ease-nonlinear);
}

.tag-toggle-pill.active {
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

.phase-inputs-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

@media (max-width: 520px) {
  .phase-inputs-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.mono {
  font-family: 'Cascadia Code', 'JetBrains Mono', monospace;
}
</style>
