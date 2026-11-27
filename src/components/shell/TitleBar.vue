<script setup lang="ts">
import { computed } from 'vue'
import { VlTitleBar, VlIcon } from '@valance-ui/vue'
import { useWorkbench } from '../../composables/useWorkbench'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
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
const eff = useEffectSimulation()
const { doses } = useDoseHistory()
const { startNew: startNewPlan } = usePlan()

const desktopCenterText = computed(() => {
  if (activeTab.value.kind !== 'curve') {
    return `${activeTab.value.subtitle ?? 'VALENCE'} / ${activeTab.value.title}`
  }
  const first = sim.summaries.value[0]
  if (first) {
    const val = first.calibratedCurrent ?? first.current
    return `${first.zhName || first.name} ${formatConcentration(val, first.unit)} · ${doses.value.length} 条记录`
  }
  const effFirst = eff.effectSummaries.value[0]
  if (effFirst) {
    return `${effFirst.zhName || effFirst.name} ${effFirst.phaseLabel} ${Math.round(effFirst.currentIntensity * 100)}% · ${doses.value.length} 条记录`
  }
  return `Valence · ${doses.value.length} 条用药记录`
})

const mobileTitle = computed(() => {
  switch (mobileTab.value) {
    case 'curve': {
      const hasPk = sim.rawResults.value.length > 0
      const hasEff = eff.hasEffectDoses.value
      if (hasEff && !hasPk) return '药效曲线'
      if (hasEff && hasPk) return '浓度与药效'
      return '浓度曲线'
    }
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
  <VlTitleBar
    :mode="isMobile ? 'mobile' : isDual ? 'tablet' : 'desktop'"
    brand-name="VALENCE"
    brand-tag="PK WORKBENCH"
    :center-text="isMobile ? mobileTitle : desktopCenterText"
    :center-active="isMobile || sim.summaries.value.length > 0 || eff.hasEffectDoses.value"
    :left-active="isMobile ? mobileDrawerOpen : leftShown"
    :right-active="rightShown"
    :show-right-toggle="!isMobile"
    :left-title="isMobile ? '呼出左侧边栏（物质库与设置）' : '显示/隐藏左侧面板 (Ctrl+B)'"
    right-title="显示/隐藏右侧血检与检查器 (Ctrl+Shift+B)"
    @toggle-left="isMobile ? toggleMobileDrawer() : toggleLeftPanel()"
    @toggle-right="toggleRightPanel"
  >
    <template v-if="isMobile" #right>
      <button
        type="button"
        class="mobile-action-pill shape-pill"
        @click="mobileAction.run"
      >
        <VlIcon name="plus" :size="12" />
        <span>{{ mobileAction.label }}</span>
      </button>
    </template>
  </VlTitleBar>
</template>

<style scoped>
.mobile-action-pill {
  height: var(--titlebar-mobile-btn, clamp(40px, 10.6vw, 46px));
  padding: 0 clamp(14px, 3.8vw, 18px);
  border-radius: calc(var(--titlebar-mobile-btn, clamp(40px, 10.6vw, 46px)) / 2);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--ui-font-md);
  font-weight: 800;
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
  white-space: nowrap;
  transition: background-color 0.16s var(--ease-decel);
}
</style>
