<script setup lang="ts">
import { VlIcon, VlScrollArea } from '@valance-ui/vue'
import { usePlan, type Plan } from '../../composables/usePlan'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const { t } = useTvpI18n()

const {
  groupedPlans,
  plans,
  searchQuery,
  selectedPlanId,
  setSearch,
  startNew,
  startEdit,
  deletePlan,
  applyPlan,
} = usePlan()
const { openPlanEditorTab, openCurveTab } = useWorkbench()
const toast = useToast()

function handleCreateNew() {
  startNew()
  openPlanEditorTab(t.value.tabs.planNew)
}

function handleEdit(plan: Plan) {
  startEdit(plan)
  openPlanEditorTab(t.value.tabs.planEdit(plan.name))
}

async function handleApply(plan: Plan) {
  const count = await applyPlan(plan.id)
  if (count > 0) {
    toast.success(t.value.plans.appliedToast(plan.name || t.value.plans.unnamed, count))
    openCurveTab()
  } else {
    toast.error(t.value.plans.emptyPlanToast)
  }
}

async function handleDelete(plan: Plan) {
  await deletePlan(plan.id)
  toast.success(t.value.plans.deletedToast(plan.name || t.value.plans.unnamed))
}
</script>

<template>
  <div class="sidebar-pane shape-rect">
    <div v-if="!hideHeader" class="panel-header shape-rect">
      <span class="panel-title">{{ t.plans.title }}</span>
      <button type="button" class="head-pill shape-pill" @click="handleCreateNew">
        <VlIcon name="plus" :size="11" />
        <span>{{ t.plans.newBtn }}</span>
      </button>
    </div>

    <div class="search-bar-row shape-rect">
      <div class="flat-input-box pill" style="flex: 1">
        <VlIcon name="search" :size="13" style="color: var(--accent-primary-text); flex-shrink: 0" />
        <input
          type="text"
          class="flat-input"
          :placeholder="t.plans.searchPlaceholder"
          :value="searchQuery"
          @input="setSearch(($event.target as HTMLInputElement).value)"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="clear-dot shape-circle"
          :title="t.plans.clearSearchTitle"
          @click="setSearch('')"
        >
          <VlIcon name="close" :size="9" />
        </button>
      </div>
    </div>

    <div class="context-bar shape-rect">
      <span class="context-label">{{ t.plans.savedLabel }}</span>
      <span class="context-meta">{{ t.plans.countText(plans.length) }}</span>
    </div>

    <VlScrollArea class="pane-scroll">
      <div class="pane-list-inner">
        <div v-if="!groupedPlans.length" class="pane-empty">
          <div class="empty-dot shape-circle" />
          <div class="empty-title">{{ t.plans.emptyTitle }}</div>
          <div class="empty-desc">{{ t.plans.emptyDesc }}</div>
        </div>

        <div v-else class="plan-groups">
          <section v-for="g in groupedPlans" :key="g.date" class="plan-group">
            <div class="group-head shape-rect">
              <span class="group-accent shape-rect" />
              <span class="group-date">{{ g.date }}</span>
            </div>

            <div
              v-for="p in g.plans"
              :key="p.id"
              class="plan-row shape-rect"
              :class="{ active: selectedPlanId === p.id }"
              @click="handleEdit(p)"
            >
              <div class="plan-info">
                <div class="plan-title-row">
                  <strong class="plan-name">{{ p.name || t.plans.unnamed }}</strong>
                  <span v-if="p.reminder?.enabled" class="plan-rem-badge shape-pill">
                    <VlIcon name="bell" :size="10" />
                    <span>{{ p.reminder.time }}</span>
                  </span>
                </div>
                <small class="plan-sub">{{ p.description || t.plans.dosesCountDesc(p.doses.length) }}</small>
              </div>
              <div class="plan-actions" @click.stop>
                <button
                  type="button"
                  class="mini-action apply"
                  :title="t.plans.applyTitle"
                  @click="handleApply(p)"
                >
                  <VlIcon name="play" :size="12" />
                </button>
                <button
                  type="button"
                  class="mini-action del"
                  :title="t.plans.deleteTitle"
                  @click="handleDelete(p)"
                >
                  <VlIcon name="trash" :size="12" />
                </button>
              </div>
            </div>
          </section>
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
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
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
  background-color: var(--accent-secondary);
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

.plan-groups {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.plan-group {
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
  background-color: var(--accent-secondary);
}

.group-date {
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--text-primary);
}

.plan-row {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  cursor: pointer;
  background-color: transparent;
  transition: background-color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .plan-row:hover {
    background-color: var(--bg-hover);
  }
}

.plan-row.active {
  background-color: var(--accent-secondary-soft);
}

.plan-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.plan-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.plan-name {
  font-size: var(--ui-font-md);
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-rem-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  font-size: var(--ui-font-xs);
  font-weight: 700;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.plan-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.mini-action {
  width: 26px;
  height: 26px;
  border-radius: 0px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  transition:
    border-radius 0.32s var(--ease-m3-spatial-fast),
    transform 0.24s var(--ease-m3-spatial-fast),
    background-color 0.18s var(--ease-m3-effects),
    color 0.18s var(--ease-m3-effects);
}

@media (hover: hover) and (pointer: fine) {
  .mini-action.apply:hover {
    border-radius: 13px;
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
  }

  .mini-action.del:hover {
    border-radius: 13px;
    background-color: var(--accent-danger);
    color: var(--accent-danger-ink);
  }
}
</style>
