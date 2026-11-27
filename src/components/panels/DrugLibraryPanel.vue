<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { VlButton, VlIcon, VlInput, VlScrollArea, VlSegmentedControl, type SegmentOption } from '@valance-ui/vue'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useAppPreferences } from '../../composables/useAppPreferences'
import { useWorkbench } from '../../composables/useWorkbench'
import type { DrugRecord, DrugSource } from '../../engine'
import { getDrugPrimaryName, getDrugSecondaryName, useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const { t, locale } = useTvpI18n()

const {
  categories,
  searchQuery,
  activeSource,
  selectedDrugId,
  setSearch,
  setSource,
  selectDrug,
} = useDrugLibrary()

const { openDrugDetailTab, openCustomDrugTab } = useWorkbench()
const { showJournalDrugs } = useAppPreferences()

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

const PAGE_SIZE = 80
const expandedGroups = ref<Set<string>>(new Set(['hrt', 'custom']))
const groupLimits = ref<Record<string, number>>({})

watch([searchQuery, activeSource], () => {
  groupLimits.value = {}
})

function visibleDrugs(src: string, drugs: DrugRecord[]): DrugRecord[] {
  const limit = groupLimits.value[src] ?? PAGE_SIZE
  return drugs.length > limit ? drugs.slice(0, limit) : drugs
}

function showMoreGroup(src: string) {
  const cur = groupLimits.value[src] ?? PAGE_SIZE
  groupLimits.value = { ...groupLimits.value, [src]: cur + PAGE_SIZE }
}

function isGroupExpanded(src: string): boolean {
  if (searchQuery.value.trim() || activeSource.value !== 'all') return true
  return expandedGroups.value.has(src)
}

function toggleGroup(src: string) {
  const next = new Set(expandedGroups.value)
  if (next.has(src)) next.delete(src)
  else next.add(src)
  expandedGroups.value = next
}

function handlePickDrug(drug: DrugRecord) {
  selectDrug(drug.drug_id)
  openDrugDetailTab(drug)
}
</script>

<template>
  <div class="sidebar-pane shape-rect">
    <div v-if="!hideHeader" class="panel-header shape-rect">
      <span class="panel-title">{{ t.library.title }}</span>
      <VlButton
        size="xs"
        variant="secondary"
        shape="morph"
        icon="plus"
        :title="t.library.customBtnTitle"
        @click="openCustomDrugTab(null)"
      >
        {{ t.library.customBtn }}
      </VlButton>
    </div>

    <div class="search-bar-row shape-rect">
      <VlInput
        :model-value="searchQuery"
        shape="pill"
        prefix-icon="search"
        clearable
        :placeholder="t.library.searchPlaceholder"
        style="flex: 1"
        @update:model-value="setSearch"
      />
    </div>

    <div class="seg-bar shape-rect">
      <VlSegmentedControl
        :model-value="activeSource"
        :options="sourceOptions"
        size="md"
        surface="surface"
        full-width
        :aria-label="t.library.filterAria"
        @update:model-value="setSource"
      />
    </div>

    <VlScrollArea class="pane-scroll">
      <div class="pane-list-inner">
        <div v-if="!categories.length" class="pane-empty">
          <div class="empty-title">{{ t.library.emptyTitle }}</div>
        </div>

        <div v-else class="tree-list">
          <div v-for="cat in categories" :key="cat.source" class="tree-group">
            <button
              type="button"
              class="tree-row folder-row shape-rect"
              :aria-expanded="isGroupExpanded(cat.source)"
              @click="toggleGroup(cat.source)"
            >
              <span class="chevron" :class="{ rotated: isGroupExpanded(cat.source) }">
                <VlIcon name="chevron-right" :size="13" />
              </span>
              <span class="folder-icon">
                <VlIcon :name="isGroupExpanded(cat.source) ? 'folder-open' : 'folder'" :size="14" />
              </span>
              <span class="row-label">{{ cat.label }}</span>
              <span class="count-pill shape-pill">{{ cat.drugs.length }}</span>
            </button>

            <div class="tree-collapse" :class="{ open: isGroupExpanded(cat.source) }">
              <div class="tree-collapse-inner">
                <div class="tree-children">
                  <button
                    v-for="drug in visibleDrugs(cat.source, cat.drugs)"
                    :key="drug.drug_id"
                    type="button"
                    class="tree-row file-row shape-rect"
                    :class="{ active: selectedDrugId === drug.drug_id }"
                    @click="handlePickDrug(drug)"
                  >
                    <span class="active-bar shape-rect" />
                    <VlIcon name="pill" :size="13" class="drug-icon" />
                    <span class="row-label">
                      {{ getDrugPrimaryName(drug, locale) }}
                      <span v-if="getDrugSecondaryName(drug, locale)" class="zh-sub"> · {{ getDrugSecondaryName(drug, locale) }}</span>
                    </span>
                    <span
                      v-for="tagItem in (drug.tags ?? []).slice(0, 1)"
                      :key="tagItem"
                      class="group-tag journal-tag shape-pill"
                    >
                      {{ tagItem }}
                    </span>
                    <span v-if="drug.group_id || drug.category" class="group-tag shape-pill">{{ drug.group_id || drug.category }}</span>
                    <span class="unit-meta">{{ drug.dose_unit }}</span>
                  </button>

                  <button
                    v-if="(groupLimits[cat.source] ?? PAGE_SIZE) < cat.drugs.length"
                    type="button"
                    class="load-more-row shape-rect"
                    @click="showMoreGroup(cat.source)"
                  >
                    {{ t.library.loadMore(cat.drugs.length - (groupLimits[cat.source] ?? PAGE_SIZE)) }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </VlScrollArea>
  </div>
</template>

<style scoped>
.sidebar-pane {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  overflow: hidden;
  user-select: none;
}

.panel-header {
  height: 40px;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--pane-pad);
}

.panel-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  letter-spacing: 0.05em;
  color: var(--text-primary);
}

.head-pill {
  height: 24px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  transition: background-color 0.18s var(--ease-nonlinear), color 0.18s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .head-pill:hover {
    background-color: var(--accent-secondary);
    color: var(--accent-secondary-ink);
  }
}

.search-bar-row {
  display: flex;
  padding: 10px var(--pane-pad) 8px var(--pane-pad);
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

.seg-bar {
  padding: 6px var(--pane-pad);
  background-color: var(--bg-activity);
  display: flex;
}

.pane-scroll {
  flex: 1;
  min-height: 0;
}

.pane-list-inner {
  padding: var(--pane-pad) var(--pane-pad) calc(var(--pane-pad) + env(safe-area-inset-bottom, 0px)) var(--pane-pad);
}

.pane-empty {
  padding: 28px 12px;
  text-align: center;
}

.empty-title {
  font-size: var(--ui-font-md);
  color: var(--text-muted);
}

.tree-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tree-row {
  position: relative;
  flex-shrink: 0;
  width: 100%;
  height: var(--ui-row-height);
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  text-align: left;
  font-size: var(--ui-font-base);
  color: var(--text-secondary);
  transition: background-color 0.16s var(--ease-nonlinear), color 0.16s var(--ease-nonlinear);
}

.tree-row:focus-visible {
  outline: none;
  background-color: var(--bg-hover);
}

@media (hover: hover) and (pointer: fine) {
  .tree-row:hover {
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }
}

.folder-row {
  font-weight: 700;
  color: var(--text-primary);
}

.chevron {
  width: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition: transform 0.28s var(--ease-nonlinear), color 0.2s var(--ease-nonlinear);
}

.chevron.rotated {
  transform: rotate(90deg);
  color: var(--accent-primary-text);
}

.folder-icon {
  color: var(--accent-primary);
  display: inline-flex;
}

.row-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.count-pill {
  font-size: var(--ui-font-xs);
  font-weight: 800;
  padding: 1px 7px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  font-variant-numeric: tabular-nums;
}

.tree-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.32s var(--ease-nonlinear), opacity 0.22s var(--ease-nonlinear);
}

.tree-collapse.open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.tree-collapse-inner {
  min-height: 0;
  overflow: hidden;
}

.tree-children {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 0 6px 0;
}

.file-row {
  padding-left: 22px;
}

.active-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.file-row.active {
  background-color: var(--accent-primary-soft);
  color: var(--text-primary);
  font-weight: 700;
}

.file-row.active .active-bar {
  background-color: var(--accent-primary);
}

.drug-icon {
  color: var(--accent-secondary-text);
}

.group-tag {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 6px;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
}

.group-tag.journal-tag {
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.unit-meta {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}

.zh-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-weight: 400;
}

.load-more-row {
  margin: 4px 8px 2px 22px;
  height: 30px;
  flex-shrink: 0;
  font-size: var(--ui-font-xs);
  font-weight: 700;
  color: var(--accent-primary-text);
  background-color: var(--bg-activity);
  text-align: center;
  transition: background-color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .load-more-row:hover {
    background-color: var(--accent-primary-soft);
  }
}
</style>
