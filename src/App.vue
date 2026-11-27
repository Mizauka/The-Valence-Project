<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import {
  VlPushDrawer,
  VlSnapPager,
  VlSplitPane,
  VlScrollArea,
  VlSegmentedControl,
  VlToast,
  type SegmentOption,
} from '@valance-ui/vue'
import TitleBar from './components/shell/TitleBar.vue'
import ActivityBar from './components/shell/ActivityBar.vue'
import TabBar from './components/shell/TabBar.vue'
import StatusBar from './components/shell/StatusBar.vue'
import MobileTabDock from './components/shell/MobileTabDock.vue'
import MobileActionSheet from './components/shell/MobileActionSheet.vue'
import LeftSidebar from './components/panels/LeftSidebar.vue'
import DoseHistoryPanel from './components/panels/DoseHistoryPanel.vue'
import DrugLibraryPanel from './components/panels/DrugLibraryPanel.vue'
import PlanListPanel from './components/panels/PlanListPanel.vue'
import SubstanceColorsPanel from './components/panels/SubstanceColorsPanel.vue'
import SettingsPanel from './components/panels/SettingsPanel.vue'
import RightPanel from './components/panels/RightPanel.vue'
import CenterWorkspace from './components/workspace/CenterWorkspace.vue'
import CreditsView from './components/workspace/CreditsView.vue'
import CurveWorkspace from './components/workspace/CurveWorkspace.vue'
import HelpView from './components/workspace/HelpView.vue'
import { useThemeMode } from './composables/useThemeMode'
import {
  useWorkbench,
  type MobileRecordsSubTab,
} from './composables/useWorkbench'
import { useEngine } from './composables/useEngine'
import { useReminders } from './composables/useReminders'
import { useTvpI18n } from './i18n'

const { t } = useTvpI18n()
useThemeMode()
const { init, error } = useEngine()
const { initPwaAndReminders } = useReminders()

const {
  DEFAULT_LEFT_WIDTH,
  DEFAULT_RIGHT_WIDTH,
  MIN_LEFT_WIDTH,
  MIN_RIGHT_WIDTH,
  DEFAULT_DUAL_SIDE_RATIO,
  viewportWidth,
  isMobile,
  isDual,
  mobileTab,
  mobileTabDirection,
  mobileRecordsSubTab,
  mobileDrawerOpen,
  mobileDrawerSection,
  mobileSheet,
  mobileDockDetent,
  dualSideRatio,
  leftWidth,
  rightWidth,
  leftShown,
  rightShown,
  ensureHydrated,
  setLeftWidth,
  setRightWidth,
  setDualSideRatio,
  toggleLeftPanel,
  toggleRightPanel,
  setMobileDrawerOpen,
  setMobileDockDetent,
  closeMobileSheet,
} = useWorkbench()

const mobileRecordsOptions = computed<SegmentOption<MobileRecordsSubTab>[]>(() => [
  { value: 'history', label: t.value.nav.mobileSubTabs.history },
  { value: 'plans', label: t.value.nav.mobileSubTabs.plans },
])

// Preset 1: Seamless horizontal pure slide when switching the 3 mobile dock tabs
const mobileDockDirection = computed<'next' | 'prev'>(() =>
  mobileTabDirection.value === 'left' ? 'next' : 'prev',
)

// Preset 3 (Vertical): Directional slide + fade when switching mobile push-drawer sidebar views
const drawerSectionOrder = ['library', 'colors', 'credits', 'settings']
const mobileDrawerDir = ref<'next' | 'prev'>('next')
watch(mobileDrawerSection, (next, prev) => {
  const fromIdx = drawerSectionOrder.indexOf(prev)
  const toIdx = drawerSectionOrder.indexOf(next)
  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
    mobileDrawerDir.value = toIdx > fromIdx ? 'next' : 'prev'
  }
})
const mobileDrawerTransitionName = computed(() =>
  mobileDrawerDir.value === 'next' ? 'vl-slide-fade-v-next' : 'vl-slide-fade-v-prev',
)

const mobileDrawerWidth = computed(() =>
  Math.min(400, Math.max(276, Math.round(viewportWidth.value * 0.86))),
)

function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    if (e.shiftKey) toggleRightPanel()
    else toggleLeftPanel()
  } else if (e.key === 'Escape' && isMobile.value) {
    if (mobileSheet.value) closeMobileSheet()
    else if (mobileDockDetent.value !== 'docked') setMobileDockDetent('docked')
    else if (mobileDrawerOpen.value) setMobileDrawerOpen(false)
  }
}

function preventGestureZoom(e: Event) {
  const target = e.target as HTMLElement | null
  if (target?.closest('.vchart-stage')) return
  e.preventDefault()
}

function preventPinchTouch(e: TouchEvent) {
  if (e.touches.length > 1) {
    const target = e.target as HTMLElement | null
    if (target?.closest('.vchart-stage')) return
    e.preventDefault()
  }
}

onMounted(() => {
  ensureHydrated()
  init()
  initPwaAndReminders()
  window.addEventListener('keydown', handleKeydown)
  document.addEventListener('gesturestart', preventGestureZoom, { passive: false })
  document.addEventListener('gesturechange', preventGestureZoom, { passive: false })
  document.addEventListener('gestureend', preventGestureZoom, { passive: false })
  document.addEventListener('touchstart', preventPinchTouch, { passive: false })
  document.addEventListener('touchmove', preventPinchTouch, { passive: false })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('gesturestart', preventGestureZoom)
  document.removeEventListener('gesturechange', preventGestureZoom)
  document.removeEventListener('gestureend', preventGestureZoom)
  document.removeEventListener('touchstart', preventPinchTouch)
  document.removeEventListener('touchmove', preventPinchTouch)
})
</script>

<template>
  <!-- ==================== PHONE SHELL (<= 640px): PUSH-DRAWER + 3-ITEM FLOATING DOCK + ACTION SHEET ==================== -->
  <VlPushDrawer
    v-if="isMobile"
    :open="mobileDrawerOpen"
    :disabled="mobileSheet !== null || mobileDockDetent !== 'docked'"
    :drawer-width="mobileDrawerWidth"
    :aria-label="t.nav.aria.mobileDrawer"
    @update:open="setMobileDrawerOpen"
  >
    <template #drawer>
      <ActivityBar />
      <div class="mobile-drawer-content shape-rect">
        <Transition :name="mobileDrawerTransitionName" mode="out-in">
          <DrugLibraryPanel v-if="mobileDrawerSection === 'library'" key="drawer-library" />
          <SubstanceColorsPanel v-else-if="mobileDrawerSection === 'colors'" key="drawer-colors" />
          <CreditsView v-else-if="mobileDrawerSection === 'credits'" key="drawer-credits" in-sidebar />
          <SettingsPanel v-else key="drawer-settings" />
        </Transition>
      </div>
    </template>

    <TitleBar />

    <div v-if="error" class="error-banner shape-rect">
      {{ t.errors.engineInitPrefix }}{{ error }}
    </div>

    <!-- Animated 3-Tab Content Stage -->
    <div class="mobile-content-stage shape-rect">
      <VlSnapPager
        :model-value="mobileTab"
        :pages="['curve', 'records', 'calibration', 'help']"
        :direction="mobileDockDirection"
        transition="fade"
        :aria-label="t.nav.aria.mobileMainPager"
      >
        <template #default="{ pageId }">
          <!-- Tab 1: Concentration Curve -->
          <div v-if="pageId === 'curve'" class="mobile-tab-view">
            <VlScrollArea class="mobile-scroll">
              <div class="mobile-tab-pad">
                <CurveWorkspace />
              </div>
            </VlScrollArea>
          </div>

          <!-- Tab 2: Records (Dose History | Medication Plans) -->
          <div v-else-if="pageId === 'records'" class="mobile-tab-view">
            <div class="mobile-sub-switcher shape-rect">
              <VlSegmentedControl
                v-model="mobileRecordsSubTab"
                :options="mobileRecordsOptions"
                size="md"
                surface="activity"
                full-width
                :aria-label="t.nav.aria.mobileRecordsSwitch"
              />
            </div>
            <div class="mobile-panel-body">
              <VlSnapPager
                :model-value="mobileRecordsSubTab"
                :pages="['history', 'plans']"
                :aria-label="t.nav.aria.mobileRecordsPager"
              >
                <template #default="{ pageId: subId }">
                  <DoseHistoryPanel v-if="subId === 'history'" hide-header />
                  <PlanListPanel v-else hide-header />
                </template>
              </VlSnapPager>
            </div>
          </div>

          <!-- Tab 3: Blood Lab Calibration -->
          <div v-else-if="pageId === 'calibration'" class="mobile-tab-view">
            <RightPanel hide-header calibration-only />
          </div>

          <!-- Tab 4: Help & DDI Harm Reduction -->
          <div v-else class="mobile-tab-view">
            <VlScrollArea class="mobile-scroll">
              <div class="mobile-tab-pad">
                <HelpView />
              </div>
            </VlScrollArea>
          </div>
        </template>
      </VlSnapPager>

      <!-- Floating Fixed-Width 3-Item Capsule Tab Dock -->
      <MobileTabDock />
    </div>

    <template #overlay>
      <MobileActionSheet />
    </template>
  </VlPushDrawer>

  <!-- ==================== DUAL-PANE (641–1080px: [1|2] <-> [2|3]) & DESKTOP (> 1080px: [1|2|3]) WORKBENCH ==================== -->
  <div v-else class="workbench-shell shape-rect">
    <TitleBar />

    <VlSplitPane
      :left-visible="leftShown"
      :right-visible="rightShown"
      :left-width="leftWidth"
      :right-width="rightWidth"
      :min-left-width="MIN_LEFT_WIDTH"
      :min-right-width="MIN_RIGHT_WIDTH"
      :default-left-width="DEFAULT_LEFT_WIDTH"
      :default-right-width="DEFAULT_RIGHT_WIDTH"
      :min-center-width="isDual ? 280 : 340"
      :dual-mode="isDual"
      :dual-side-ratio="dualSideRatio"
      :default-dual-side-ratio="DEFAULT_DUAL_SIDE_RATIO"
      :left-sash-title="isDual ? t.app.sashDual : t.app.sashLeft"
      :right-sash-title="isDual ? t.app.sashDual : t.app.sashRight"
      @update:left-width="setLeftWidth"
      @update:right-width="setRightWidth"
      @update:dual-side-ratio="setDualSideRatio"
    >
      <template #activity>
        <ActivityBar />
      </template>

      <template #left>
        <LeftSidebar />
      </template>

      <template #center>
        <TabBar />
        <div v-if="error" class="error-banner shape-rect">
          {{ t.errors.engineInitPrefix }}{{ error }}
        </div>
        <CenterWorkspace />
      </template>

      <template #right>
        <RightPanel />
      </template>
    </VlSplitPane>

    <StatusBar />
  </div>

  <!-- Global Flat Pill Toast -->
  <VlToast />
</template>

<style scoped>
/* ==================== DESKTOP & DUAL-PANE WORKBENCH ==================== */
.workbench-shell {
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--bg-base);
}

.error-banner {
  padding: 8px 14px;
  background-color: var(--accent-danger-soft);
  color: var(--accent-danger-text);
  font-size: var(--ui-font-md);
  font-weight: 700;
}

/* ==================== PHONE PUSH-DRAWER CONTENT ==================== */
.mobile-drawer-content {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.mobile-content-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--bg-base);
  --list-bottom-pad: calc(144px + var(--vl-safe-bottom, env(safe-area-inset-bottom, 0px)));
}

.mobile-tab-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.mobile-scroll {
  flex: 1;
  min-height: 0;
}

.mobile-tab-pad {
  padding: 12px 12px calc(144px + var(--vl-safe-bottom, env(safe-area-inset-bottom, 0px))) 12px;
}

.mobile-sub-switcher {
  padding: 8px 12px;
  background-color: var(--bg-surface);
  border-bottom: 1px solid var(--divider-hairline);
  display: flex;
  flex-shrink: 0;
}

.mobile-panel-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
</style>
