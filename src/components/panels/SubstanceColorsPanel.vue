<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  VlButton,
  VlDialog,
  VlEmptyState,
  VlIconButton,
  VlInput,
  VlScrollArea,
} from '@valance-ui/vue'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import {
  ALL_NAMED_SWATCHES,
  COLOR_PALETTE_FAMILIES,
  resolveSubstanceColorKey,
  useSubstanceColors,
} from '../../composables/useSubstanceColors'
import { useWorkbench } from '../../composables/useWorkbench'
import { getDrugPrimaryName, getDrugSecondaryName, useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const { locale } = useTvpI18n()
const { doses } = useDoseHistory()
const { allDrugs } = useDrugLibrary()
const { openAddDoseTab } = useWorkbench()
const {
  colorMap,
  getSubstanceColor,
  setSubstanceColor,
  randomizeSubstanceColor,
  randomizeAllColors,
} = useSubstanceColors()

const isEn = computed(() => locale.value === 'en')

interface UsedSubstanceItem {
  key: string
  primaryName: string
  secondaryName: string
  color: string
}

const usedSubstances = computed<UsedSubstanceItem[]>(() => {
  const _colorsRef = colorMap.value
  void _colorsRef
  const drugMap = new Map(allDrugs.value.map(d => [d.drug_id, d]))
  const grouped = new Map<string, { primaryName: string; secondaryName: string }>()

  for (const dose of doses.value) {
    const drug = drugMap.get(dose.drug_id)
    const key = drug
      ? resolveSubstanceColorKey(drug)
      : resolveSubstanceColorKey({ drugId: dose.drug_id, name: dose.drugName })
    if (grouped.has(key)) continue
    const parentDrug = drug?.group_id
      ? allDrugs.value.find(d => d.group_id === drug.group_id && !d.depot_model) ?? drug
      : drug
    grouped.set(key, {
      primaryName: parentDrug ? getDrugPrimaryName(parentDrug, locale.value) : (dose.drugName || key),
      secondaryName: parentDrug ? getDrugSecondaryName(parentDrug, locale.value) : '',
    })
  }

  return Array.from(grouped.entries()).map(([key, info]) => ({
    key,
    primaryName: info.primaryName,
    secondaryName: info.secondaryName,
    color: getSubstanceColor(key),
  }))
})

// Color Picker Dialog State
const dialogOpen = ref(false)
const activeKey = ref<string | null>(null)
const activeTitle = ref('')
const colorSearch = ref('')
const customHexInput = ref('')

const activeColor = computed(() => (activeKey.value ? getSubstanceColor(activeKey.value) : '#7C6FA6'))

function openColorDialog(item: UsedSubstanceItem) {
  activeKey.value = item.key
  activeTitle.value = item.primaryName
  colorSearch.value = ''
  customHexInput.value = item.color
  dialogOpen.value = true
}

function applyHex(hex: string) {
  if (!activeKey.value) return
  setSubstanceColor(activeKey.value, hex)
  customHexInput.value = hex.toUpperCase()
}

function handleHexInput(val: string) {
  customHexInput.value = val
  const clean = val.trim().startsWith('#') ? val.trim() : `#${val.trim()}`
  if (/^#[0-9a-fA-F]{6}$/.test(clean) && activeKey.value) {
    setSubstanceColor(activeKey.value, clean)
  }
}

function handleRandomizeActive() {
  if (!activeKey.value) return
  const next = randomizeSubstanceColor(activeKey.value)
  customHexInput.value = next
}

function handleRandomizeAll() {
  randomizeAllColors(usedSubstances.value.map(s => s.key))
}

const filteredFamilies = computed(() => {
  const q = colorSearch.value.trim().toLowerCase()
  if (!q) return COLOR_PALETTE_FAMILIES
  return COLOR_PALETTE_FAMILIES.map(fam => ({
    ...fam,
    swatches: fam.swatches.filter(
      sw =>
        sw.zh.toLowerCase().includes(q) ||
        sw.en.toLowerCase().includes(q) ||
        sw.familyZh.toLowerCase().includes(q) ||
        sw.familyEn.toLowerCase().includes(q) ||
        sw.hex.toLowerCase().includes(q),
    ),
  })).filter(fam => fam.swatches.length > 0)
})

const matchedSwatchCount = computed(() =>
  colorSearch.value.trim()
    ? filteredFamilies.value.reduce((acc, f) => acc + f.swatches.length, 0)
    : ALL_NAMED_SWATCHES.length,
)
</script>

<template>
  <div class="colors-panel shape-rect">
    <div v-if="!hideHeader" class="panel-header shape-rect">
      <span class="panel-title">{{ isEn ? 'Substance Colors' : '物质配色' }}</span>
      <VlButton
        v-if="usedSubstances.length"
        size="xs"
        variant="secondary"
        shape="pill"
        icon="sparkles"
        @click="handleRandomizeAll"
      >
        {{ isEn ? 'Shuffle' : '全部随机' }}
      </VlButton>
    </div>

    <VlScrollArea class="colors-scroll">
      <div class="colors-body">
        <VlEmptyState
          v-if="usedSubstances.length === 0"
          compact
          shape="clover-4"
          :morph-shapes="['clover-4', 'cookie-7', 'flower']"
          icon="palette"
          :title="isEn ? 'No substances yet' : '暂无已使用物质'"
          :cta-label="isEn ? 'Log Dose' : '记录用药'"
          cta-icon="plus"
          @action="openAddDoseTab()"
        />

        <div v-else class="substance-list">
          <div
            v-for="item in usedSubstances"
            :key="item.key"
            class="substance-row shape-rect"
          >
            <span class="row-bar shape-rect" :style="{ backgroundColor: item.color }" />

            <div class="row-meta">
              <strong class="row-name">{{ item.primaryName }}</strong>
              <span v-if="item.secondaryName" class="row-sub">{{ item.secondaryName }}</span>
            </div>

            <div class="row-actions">
              <VlButton
                size="xs"
                variant="outline"
                shape="pill"
                :title="isEn ? 'Choose color' : '选择颜色'"
                @click="openColorDialog(item)"
              >
                <span class="btn-swatch shape-circle" :style="{ backgroundColor: item.color }" />
                <code class="btn-hex">{{ item.color }}</code>
              </VlButton>

              <VlIconButton
                icon="refresh"
                size="xs"
                :title="isEn ? 'Random' : '随机'"
                @click="randomizeSubstanceColor(item.key)"
              />
            </div>
          </div>
        </div>
      </div>
    </VlScrollArea>

    <!-- Rich Gradient Color Picker Dialog -->
    <VlDialog
      :open="dialogOpen"
      :title="activeTitle ? `${isEn ? 'Color' : '选择颜色'} · ${activeTitle}` : (isEn ? 'Choose Color' : '选择颜色')"
      width="min(460px, 94vw)"
      @update:open="(v) => (dialogOpen = v)"
    >
      <div class="color-dlg-body">
        <VlInput
          v-model="colorSearch"
          shape="pill"
          prefix-icon="search"
          clearable
          :placeholder="isEn ? 'Search hue or hex (e.g. blue, rose, #5A)...' : '搜索色系或色值（如 蓝、玫瑰、莫兰迪、#...）'"
        />

        <VlScrollArea class="palette-scroll">
          <div class="palette-groups">
            <div v-for="fam in filteredFamilies" :key="fam.id" class="palette-family">
              <span class="family-label">{{ isEn ? fam.en : fam.zh }}</span>
              <div class="family-swatches">
                <button
                  v-for="sw in fam.swatches"
                  :key="sw.hex"
                  type="button"
                  class="grad-swatch shape-rect"
                  :class="{ active: activeColor.toUpperCase() === sw.hex }"
                  :style="{ backgroundColor: sw.hex }"
                  :title="`${isEn ? sw.en : sw.zh} (${sw.hex})`"
                  @click="applyHex(sw.hex)"
                />
              </div>
            </div>

            <div v-if="matchedSwatchCount === 0" class="palette-empty">
              {{ isEn ? 'No matching colors' : '未找到匹配色系' }}
            </div>
          </div>
        </VlScrollArea>

        <div class="custom-hex-row">
          <label class="native-swatch shape-rect" :style="{ backgroundColor: activeColor }" :title="isEn ? 'Custom picker' : '自由取色'">
            <input
              type="color"
              class="native-input"
              :value="activeColor"
              @input="applyHex(($event.target as HTMLInputElement).value)"
            />
          </label>
          <VlInput
            :model-value="customHexInput"
            placeholder="#6A8CAF"
            style="flex: 1"
            @update:model-value="handleHexInput"
          />
          <VlButton size="sm" variant="secondary" icon="refresh" @click="handleRandomizeActive">
            {{ isEn ? 'Random' : '随机' }}
          </VlButton>
        </div>
      </div>
    </VlDialog>
  </div>
</template>

<style scoped>
.colors-panel {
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

.colors-scroll {
  flex: 1;
  min-height: 0;
}

.colors-body {
  padding: 10px 12px;
}

.substance-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.substance-row {
  position: relative;
  padding: 9px 10px 9px 13px;
  background-color: var(--bg-activity);
  border: 1px solid var(--divider-hairline);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.row-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
}

.row-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.row-name {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.btn-swatch {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
}

.btn-hex {
  font-size: 10.5px;
  font-weight: 700;
  font-family: 'Cascadia Code', 'JetBrains Mono', monospace;
}

.color-dlg-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.palette-scroll {
  height: min(48dvh, 330px);
  border: 1px solid var(--divider-hairline);
  background-color: var(--bg-base);
}

.palette-groups {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.palette-family {
  display: grid;
  grid-template-columns: 64px 1fr;
  align-items: center;
  gap: 8px;
}

.family-label {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.family-swatches {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 3px;
}

.grad-swatch {
  height: 24px;
  border: 2px solid transparent;
  transition: transform 0.12s var(--ease-standard), border-color 0.12s var(--ease-standard);
}

.grad-swatch.active {
  border-color: var(--text-primary);
  transform: scale(1.08);
  z-index: 1;
}

.palette-empty {
  padding: 20px;
  text-align: center;
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
}

.custom-hex-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.native-swatch {
  position: relative;
  width: 34px;
  height: 34px;
  border: 1px solid var(--divider-strong);
  flex-shrink: 0;
  cursor: pointer;
}

.native-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
</style>
