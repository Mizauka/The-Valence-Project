<script setup lang="ts">
import { computed } from 'vue'
import { VlTitleBar, VlIcon, VlIconButton } from '@valance-ui/vue'
import { useWorkbench } from '../../composables/useWorkbench'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { usePlan } from '../../composables/usePlan'
import { formatConcentration } from '../../engine'
import {
  getDrugPrimaryName,
  getLocalizedEffectPhaseLabel,
  resolveDisplayDrugName,
  useTvpI18n,
} from '../../i18n'

const { t, locale } = useTvpI18n()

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
const { allDrugs } = useDrugLibrary()
const { startNew: startNewPlan } = usePlan()

const desktopActiveTabTitle = computed(() => {
  const tab = activeTab.value
  switch (tab.kind) {
    case 'curve': return t.value.tabs.curve
    case 'add-dose': return t.value.tabs.addDose
    case 'credits': return t.value.tabs.creditsTitle
    case 'help': return locale.value === 'en' ? 'Help & DDI' : '帮助与安全'
    case 'drug-detail':
      return resolveDisplayDrugName(tab.drugId || '', tab.title, allDrugs.value, locale.value)
    default: return tab.title
  }
})

const desktopCenterText = computed(() => {
  if (activeTab.value.kind !== 'curve') {
    return `${activeTab.value.subtitle ?? 'VALENCE'} / ${desktopActiveTabTitle.value}`
  }
  const first = sim.summaries.value[0]
  if (first) {
    const val = first.calibratedCurrent ?? first.current
    const drugName = getDrugPrimaryName(
      { drug_id: allDrugs.value.find(d => d.name === first.name || d.group_id === first.groupId)?.drug_id, name: first.name, zhName: first.zhName },
      locale.value,
    )
    return `${drugName} ${formatConcentration(val, first.unit)} · ${t.value.titleBar.desktop.recordsSuffix(doses.value.length)}`
  }
  const effFirst = eff.effectSummaries.value[0]
  if (effFirst) {
    const drugName = getDrugPrimaryName(
      { drugId: effFirst.drugId, name: effFirst.name, zhName: effFirst.zhName },
      locale.value,
    )
    const phaseLabel = getLocalizedEffectPhaseLabel(effFirst.phase, locale.value)
    return `${drugName} ${phaseLabel} ${Math.round(effFirst.currentIntensity * 100)}% · ${t.value.titleBar.desktop.recordsSuffix(doses.value.length)}`
  }
  return t.value.titleBar.desktop.fallbackRecords(doses.value.length)
})

const mobileTitle = computed(() => {
  switch (mobileTab.value) {
    case 'curve': {
      const hasPk = sim.rawResults.value.length > 0
      const hasEff = eff.hasEffectDoses.value
      if (hasEff && !hasPk) return t.value.titleBar.mobile.curveEffect
      if (hasEff && hasPk) return t.value.titleBar.mobile.curveBoth
      return t.value.titleBar.mobile.curvePk
    }
    case 'records':
      return mobileRecordsSubTab.value === 'plans'
        ? t.value.titleBar.mobile.recordsPlans
        : t.value.titleBar.mobile.recordsHistory
    case 'calibration':
      return t.value.titleBar.mobile.calibration
    case 'help':
      return locale.value === 'en' ? 'Help & DDI' : '帮助与安全'
  }
})

const mobileAction = computed<{ label: string; run: () => void }>(() => {
  if (mobileTab.value === 'records' && mobileRecordsSubTab.value === 'plans') {
    return {
      label: t.value.titleBar.quickActions.newPlan,
      run: () => {
        startNewPlan()
        openPlanEditorTab(t.value.tabs.planNew)
      },
    }
  }
  if (mobileTab.value === 'calibration') {
    return { label: t.value.titleBar.quickActions.addLab, run: () => openLabSheet(null) }
  }
  return { label: t.value.titleBar.quickActions.logDose, run: () => openAddDoseTab() }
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
    :left-title="isMobile ? t.titleBar.leftTitleMobile : t.titleBar.leftTitleDesktop"
    :right-title="t.titleBar.rightTitleDesktop"
    @toggle-left="isMobile ? toggleMobileDrawer() : toggleLeftPanel()"
    @toggle-right="toggleRightPanel"
  >
    <template #right>
      <template v-if="isMobile">
        <button
          type="button"
          class="mobile-action-pill shape-pill"
          @click="mobileAction.run"
        >
          <VlIcon name="plus" :size="12" />
          <span>{{ mobileAction.label }}</span>
        </button>
      </template>
      <template v-else>
        <VlIconButton
          icon="panel-left"
          size="sm"
          tone="primary"
          :active="leftShown"
          :title="t.titleBar.leftTitleDesktop"
          @click="toggleLeftPanel()"
        />
        <VlIconButton
          icon="panel-right"
          size="sm"
          tone="secondary"
          :active="rightShown"
          :title="t.titleBar.rightTitleDesktop"
          @click="toggleRightPanel()"
        />
      </template>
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
