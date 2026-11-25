<script setup lang="ts">
import { computed } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import { useWorkbench } from '../../composables/useWorkbench'
import { useSimulation } from '../../composables/useSimulation'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { usePlan } from '../../composables/usePlan'
import { formatConcentration } from '../../engine'

const {
  isMobile,
  isDual,
  mobileTab,
  mobileRecordsSubTab,
  mobileDrawerOpen,
  leftShown,
  rightShown,
  activeTab,
  toggleLeftPanel,
  toggleRightPanel,
  toggleMobileDrawer,
  openAddDoseTab,
  openPlanEditorTab,
  openLabSheet,
} = useWorkbench()

const sim = useSimulation()
const { doses } = useDoseHistory()
const { startNew: startNewPlan } = usePlan()

const desktopCenterText = computed(() => {
  if (activeTab.value.kind !== 'curve') {
    return `${activeTab.value.subtitle ?? 'VALENCE'} / ${activeTab.value.title}`
  }
  const first = sim.summaries.value[0]
  if (first) {
    const val = first.calibratedCurrent ?? first.current
    return `${first.name} ${formatConcentration(val, first.unit)} · ${doses.value.length} 条记录`
  }
  return `Valence · ${doses.value.length} 条用药记录`
})

const mobileTitle = computed(() => {
  switch (mobileTab.value) {
    case 'curve': return '浓度曲线'
    case 'records': return mobileRecordsSubTab.value === 'plans' ? '周期方案' : '用药记录'
    case 'calibration': return '血检校准'
  }
})

const mobileAction = computed<{ label: string; run: () => void }>(() => {
  if (mobileTab.value === 'records' && mobileRecordsSubTab.value === 'plans') {
    return {
      label: '新建方案',
      run: () => {
        startNewPlan()
        openPlanEditorTab('新建方案')
      },
    }
  }
  if (mobileTab.value === 'calibration') {
    return { label: '录入血检', run: () => openLabSheet(null) }
  }
  return { label: '记录用药', run: () => openAddDoseTab() }
})
</script>

<template>
  <header class="titlebar shape-rect" :class="{ mobile: isMobile, tablet: isDual }">
    <!-- Mobile Top Bar: CatsOnPlains Layout (Left Drawer Toggle + Center Pill + Right Action) -->
    <template v-if="isMobile">
      <div class="titlebar-left">
        <button
          type="button"
          class="panel-toggle"
          :class="{ active: mobileDrawerOpen }"
          title="呼出左侧边栏（物质库与设置）"
          @click="toggleMobileDrawer"
        >
          <IconGlyph name="panel-left" :size="16" />
        </button>
      </div>

      <div class="titlebar-center">
        <div class="center-pill shape-pill">
          <span class="center-dot shape-circle active" />
          <span class="center-text">{{ mobileTitle }}</span>
        </div>
      </div>

      <div class="titlebar-right">
        <button
          type="button"
          class="mobile-action-pill shape-pill"
          @click="mobileAction.run"
        >
          <IconGlyph name="plus" :size="12" />
          <span>{{ mobileAction.label }}</span>
        </button>
      </div>
    </template>

    <!-- Tablet / Desktop Top Bar: Brand + Live Status Pill + Left/Right Panel Toggles -->
    <template v-else>
      <div class="titlebar-left">
        <div class="brand-mark">
          <span class="brand-dot shape-circle" />
          <span class="brand-name">VALENCE</span>
          <span v-if="!isDual" class="brand-tag shape-pill">PK WORKBENCH</span>
        </div>
      </div>

      <div class="titlebar-center">
        <div class="center-pill shape-pill">
          <span class="center-dot shape-circle" :class="{ active: sim.summaries.value.length > 0 }" />
          <span class="center-text">{{ desktopCenterText }}</span>
        </div>
      </div>

      <div class="titlebar-right">
        <button
          type="button"
          class="panel-toggle"
          :class="{ active: leftShown }"
          title="显示/隐藏左侧面板 (Ctrl+B)"
          @click="toggleLeftPanel"
        >
          <IconGlyph name="panel-left" :size="15" />
        </button>

        <button
          type="button"
          class="panel-toggle secondary"
          :class="{ active: rightShown }"
          title="显示/隐藏右侧血检与检查器 (Ctrl+Shift+B)"
          @click="toggleRightPanel"
        >
          <IconGlyph name="panel-right" :size="15" />
        </button>
      </div>
    </template>
  </header>
</template>

<style scoped>
.titlebar {
  height: 42px;
  min-height: 42px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 var(--pane-pad);
  background-color: var(--bg-titlebar);
  user-select: none;
  gap: 12px;
}

.titlebar.tablet {
  grid-template-columns: auto 1fr auto;
  gap: 10px;
}

.titlebar.mobile {
  height: 50px;
  min-height: 50px;
  grid-template-columns: auto 1fr auto;
  gap: 10px;
}

.titlebar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.brand-dot {
  width: 10px;
  height: 10px;
  background-color: var(--accent-primary);
  display: inline-block;
  flex-shrink: 0;
}

.brand-name {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--text-primary);
  white-space: nowrap;
}

.brand-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 2px 9px;
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  white-space: nowrap;
  flex-shrink: 0;
}

.titlebar-center {
  display: flex;
  justify-content: center;
  min-width: 0;
}

.center-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 14px;
  background-color: var(--bg-base);
  max-width: 440px;
  min-width: 0;
}

.titlebar.mobile .center-pill {
  max-width: 100%;
  height: 32px;
}

.center-dot {
  width: 7px;
  height: 7px;
  background-color: var(--text-muted);
  flex-shrink: 0;
  transition: background-color 0.2s var(--ease-standard);
}

.center-dot.active {
  background-color: var(--accent-primary);
}

.center-text {
  font-size: var(--ui-font-md);
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}

.titlebar-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.mobile-action-pill {
  height: 30px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-font-sm);
  font-weight: 800;
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
  white-space: nowrap;
}

.panel-toggle {
  width: 28px;
  height: 28px;
  border-radius: 0%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  background-color: var(--bg-chip);
  flex-shrink: 0;
  transition:
    border-radius 0.32s var(--ease-nonlinear),
    background-color 0.22s var(--ease-nonlinear),
    color 0.22s var(--ease-nonlinear);
}

.titlebar.mobile .panel-toggle {
  width: 32px;
  height: 32px;
}

@media (hover: hover) and (pointer: fine) {
  .panel-toggle:hover {
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }
}

.panel-toggle.active {
  border-radius: 50%;
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
}

.panel-toggle.secondary.active {
  border-radius: 50%;
  background-color: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}
</style>
