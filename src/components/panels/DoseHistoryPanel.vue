<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlIcon, VlScrollArea } from '@valance-ui/vue'
import { useDoseHistory, type DoseGroup } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useWorkbench } from '../../composables/useWorkbench'
import { formatDoseAmount } from '../../engine'
import { formatTimeHM } from '../../composables/useDateTime'
import { getLocalizedRouteLabel, resolveDisplayDrugName, useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const { t, locale } = useTvpI18n()
const { allDrugs } = useDrugLibrary()
const { groups, filteredDoses, doses, searchQuery, setSearch } = useDoseHistory()
const { editingDoseId, openAddDoseTab, openDoseInspector } = useWorkbench()

// Progressive windowing so 1,600+ dose histories mount and scroll smoothly at 60fps
const PAGE_SIZE = 80
const visibleLimit = ref(PAGE_SIZE)

watch(searchQuery, () => {
  visibleLimit.value = PAGE_SIZE
})

const visibleGroups = computed<DoseGroup[]>(() => {
  const limit = visibleLimit.value
  let count = 0
  const out: DoseGroup[] = []
  for (const g of groups.value) {
    if (count >= limit) break
    const remaining = limit - count
    if (g.doses.length <= remaining) {
      out.push(g)
      count += g.doses.length
    } else {
      out.push({
        date: g.date,
        timestamp: g.timestamp,
        doses: g.doses.slice(0, remaining),
      })
      count += remaining
    }
  }
  return out
})

const remainingCount = computed(() => Math.max(0, filteredDoses.value.length - visibleLimit.value))

function loadMore() {
  visibleLimit.value += PAGE_SIZE
}

function handleListScroll(el: HTMLElement) {
  if (remainingCount.value <= 0) return
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
    loadMore()
  }
}
</script>

<template>
  <div class="sidebar-pane shape-rect">
    <div v-if="!hideHeader" class="panel-header shape-rect">
      <span class="panel-title">{{ t.history.title }}</span>
      <button
        type="button"
        class="head-pill shape-pill"
        :title="t.history.recordBtnTitle"
        @click="openAddDoseTab()"
      >
        <VlIcon name="plus" :size="11" />
        <span>{{ t.history.recordBtn }}</span>
      </button>
    </div>

    <div class="search-bar-row shape-rect">
      <div class="flat-input-box pill" style="flex: 1">
        <VlIcon name="search" :size="13" style="color: var(--accent-primary-text)" />
        <input
          type="text"
          class="flat-input"
          :placeholder="t.history.searchPlaceholder"
          :value="searchQuery"
          @input="setSearch(($event.target as HTMLInputElement).value)"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="clear-dot shape-circle"
          @click="setSearch('')"
        >
          <VlIcon name="close" :size="9" />
        </button>
      </div>
    </div>

    <div class="context-bar shape-rect">
      <span class="context-label">{{ t.history.timelineLabel }}</span>
      <span class="context-meta">{{ t.history.countText(doses.length) }}</span>
    </div>

    <VlScrollArea class="pane-scroll" @scroll="handleListScroll">
      <div class="pane-list-inner">
        <div v-if="!visibleGroups.length" class="pane-empty">
          <div class="empty-dot shape-circle" />
          <div class="empty-title">{{ searchQuery ? t.history.emptyFiltered : t.history.emptyDefault }}</div>
          <div class="empty-desc">{{ t.history.emptyDesc }}</div>
        </div>

        <div v-else class="date-groups">
          <section v-for="group in visibleGroups" :key="group.date" class="date-group">
            <div class="group-head shape-rect">
              <span class="group-accent shape-rect" />
              <span class="group-date">{{ group.date }}</span>
              <span class="group-count shape-pill">{{ group.doses.length }}</span>
            </div>

            <div class="dose-rows">
              <button
                v-for="d in group.doses"
                :key="d.dose_id"
                type="button"
                class="dose-row shape-rect"
                :class="{ active: editingDoseId === d.dose_id }"
                @click="openDoseInspector(d.dose_id)"
              >
                <span class="row-bar shape-rect" />
                <span class="row-time">{{ formatTimeHM(d.timestamp) }}</span>
                <span class="row-main">
                  <strong class="row-name">{{ resolveDisplayDrugName(d.drug_id, d.drugName, allDrugs, locale) }}</strong>
                  <small class="row-sub">
                    {{ formatDoseAmount(d.display_amount) }} {{ d.display_unit }} · {{ getLocalizedRouteLabel(d.route_of_administration, locale) }}
                  </small>
                </span>
                <VlIcon name="chevron-right" :size="12" class="row-arrow" />
              </button>
            </div>
          </section>

          <button
            v-if="remainingCount > 0"
            type="button"
            class="flat-btn secondary load-more-doses"
            @click="loadMore"
          >
            {{ t.history.loadMore(remainingCount) }}
          </button>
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
  gap: 8px;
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
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
  transition: background-color 0.18s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .head-pill:hover {
    background-color: var(--accent-primary-hover);
  }
}

.search-bar-row {
  display: flex;
  padding: 10px var(--pane-pad) 10px var(--pane-pad);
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

.context-bar {
  height: 30px;
  min-height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--pane-pad);
  background-color: var(--bg-activity);
}

.context-label {
  font-size: var(--ui-font-sm);
  font-weight: 700;
  color: var(--text-secondary);
}

.context-meta {
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.pane-scroll {
  flex: 1;
  min-height: 0;
}

.pane-list-inner {
  padding: var(--pane-pad) var(--pane-pad) var(--list-bottom-pad, var(--pane-pad)) var(--pane-pad);
}

.pane-empty {
  padding: 32px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}

.empty-dot {
  width: 12px;
  height: 12px;
  background-color: var(--accent-primary);
}

.empty-title {
  font-size: var(--ui-font-base);
  font-weight: 700;
  color: var(--text-primary);
}

.empty-desc {
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
  line-height: 1.6;
}

.date-groups {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.date-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.group-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 4px 8px;
  background-color: var(--bg-activity);
}

.group-accent {
  width: 3px;
  height: 12px;
  background-color: var(--accent-primary);
}

.group-date {
  flex: 1;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.group-count {
  font-size: var(--ui-font-xs);
  font-weight: 800;
  padding: 1px 7px;
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-variant-numeric: tabular-nums;
}

.dose-rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dose-row {
  position: relative;
  flex-shrink: 0;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 10px;
  text-align: left;
  transition: background-color 0.16s var(--ease-standard);
}

.dose-row:focus-visible {
  outline: none;
  background-color: var(--bg-hover);
}

@media (hover: hover) and (pointer: fine) {
  .dose-row:hover {
    background-color: var(--bg-hover);
  }
}

.dose-row.active {
  background-color: var(--accent-primary-soft);
}

.row-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.dose-row.active .row-bar {
  background-color: var(--accent-primary);
}

.row-time {
  font-size: var(--ui-font-sm);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--accent-secondary-text);
  flex-shrink: 0;
}

.row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.row-name {
  font-size: var(--ui-font-md);
  font-weight: 700;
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
  font-variant-numeric: tabular-nums;
}

.row-arrow {
  color: var(--text-muted);
  flex-shrink: 0;
}

.load-more-doses {
  width: 100%;
  margin-top: 6px;
}
</style>
