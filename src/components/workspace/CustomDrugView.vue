<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import type { ModelType } from '../../engine'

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

  const saved = await createDrug({
    drug_id: drugId,
    name: name.value.trim(),
    model_type: modelType.value,
    depot_model: false,
    group_id: groupId.value.trim(),
    dose_unit: doseUnit.value,
    display_unit: displayUnit.value,
    molecular_weight: parseFloat(molecularWeight.value) || 0,
    routes: [{ route: route.value, unit: doseUnit.value }],
    parameters: params,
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
          <IconGlyph name="check" :size="13" />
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
          <div class="flat-input-box">
            <select
              class="flat-select"
              :value="modelType"
              @change="modelType = ($event.target as HTMLSelectElement).value as ModelType"
            >
              <option value="one_compartment">一室模型 (Bateman)</option>
              <option value="two_compartment">二室模型 (精确特征根)</option>
            </select>
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">默认给药途径</label>
          <div class="flat-input-box">
            <select
              class="flat-select"
              :value="route"
              @change="route = ($event.target as HTMLSelectElement).value"
            >
              <option value="oral">口服</option>
              <option value="sublingual">舌下</option>
              <option value="injection">注射</option>
              <option value="gel">凝胶</option>
              <option value="transdermal">透皮</option>
              <option value="rectal">直肠</option>
            </select>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="flat-field">
          <label class="flat-label">剂量单位</label>
          <div class="flat-input-box">
            <select
              class="flat-select"
              :value="doseUnit"
              @change="doseUnit = ($event.target as HTMLSelectElement).value"
            >
              <option value="mg">mg</option>
              <option value="µg">µg</option>
              <option value="g">g</option>
              <option value="mL">mL</option>
            </select>
          </div>
        </div>

        <div class="flat-field">
          <label class="flat-label">血药浓度单位</label>
          <div class="flat-input-box">
            <select
              class="flat-select"
              :value="displayUnit"
              @change="displayUnit = ($event.target as HTMLSelectElement).value"
            >
              <option value="pg/mL">pg/mL</option>
              <option value="ng/mL">ng/mL</option>
              <option value="µg/mL">µg/mL</option>
              <option value="mg/L">mg/L</option>
            </select>
          </div>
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

      <div v-if="inSheet" class="sheet-actions">
        <button type="button" class="flat-btn" style="flex: 1" @click="closeTab('custom-drug')">取消</button>
        <button type="button" class="flat-btn primary" style="flex: 1.6" :disabled="!canSave" @click="handleSave">
          <IconGlyph name="check" :size="13" />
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
</style>
