<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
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
import SettingsPanel from './components/panels/SettingsPanel.vue'
import RightPanel from './components/panels/RightPanel.vue'
import CenterWorkspace from './components/workspace/CenterWorkspace.vue'
import CurveWorkspace from './components/workspace/CurveWorkspace.vue'
import CustomScrollArea from './components/ui/CustomScrollArea.vue'
import SlidingSegmentedControl, { type SegmentOption } from './components/ui/SlidingSegmentedControl.vue'
import { useThemeMode } from './composables/useThemeMode'
import {
  useWorkbench,
  type MobileRecordsSubTab,
} from './composables/useWorkbench'
import { useSplitResize } from './composables/useSplitResize'
import { useEngine } from './composables/useEngine'
import { useToast } from './composables/useToast'
import { useReminders } from './composables/useReminders'

useThemeMode()
const { init, error } = useEngine()
const { toast, dismiss } = useToast()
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
  dualSideRatio,
  leftWidth,
  rightWidth,
  leftVisible,
  rightVisible,
  leftShown,
  rightShown,
  ensureHydrated,
  setLeftWidth,
  setRightWidth,
  setDualSideRatio,
  toggleLeftPanel,
  toggleRightPanel,
  setMobileDrawerOpen,
  closeMobileSheet,
} = useWorkbench()

const mobileRecordsOptions: SegmentOption<MobileRecordsSubTab>[] = [
  { value: 'history', label: '用药记录' },
  { value: 'plans', label: '周期方案' },
]

const workbenchMainRef = ref<HTMLElement | null>(null)

const MIN_CENTER_WIDTH = 280
const MIN_DUAL_SIDE_PX = 210
const ACTIVITY_BAR_WIDTH = 50
const SASH_WIDTH = 10

/**
 * Available width for [Side Pane + Center Pane] in Dual-Pane mode.
 * In [1 | 2]: Panel 1 gets `dualSideRatio`, Panel 2 gets `1 - dualSideRatio`.
 * In [2 | 3]: Panel 2 keeps `1 - dualSideRatio`, Panel 3 gets `dualSideRatio`.
 */
function getDualAvailableWidth(): number {
  const total = workbenchMainRef.value?.clientWidth || viewportWidth.value
  return Math.max(460, total - ACTIVITY_BAR_WIDTH - SASH_WIDTH)
}

const dualSidePx = computed(() => {
  const avail = getDualAvailableWidth()
  const raw = Math.round(avail * dualSideRatio.value)
  const maxPx = Math.max(MIN_DUAL_SIDE_PX, avail - MIN_CENTER_WIDTH)
  return Math.max(MIN_DUAL_SIDE_PX, Math.min(maxPx, raw))
})

const effectiveLeftWidth = computed(() => (isDual.value ? dualSidePx.value : leftWidth.value))
const effectiveRightWidth = computed(() => (isDual.value ? dualSidePx.value : rightWidth.value))
const effectiveMinSideWidth = computed(() => (isDual.value ? MIN_DUAL_SIDE_PX : MIN_LEFT_WIDTH))

const leftSash = useSplitResize({
  side: 'left',
  getWidth: () => effectiveLeftWidth.value,
  setWidth: (nextPx) => {
    if (isDual.value) {
      setDualSideRatio(nextPx / getDualAvailableWidth())
    } else {
      setLeftWidth(nextPx)
    }
  },
  minWidth: MIN_DUAL_SIDE_PX,
  maxWidth: 680,
  defaultWidth: DEFAULT_LEFT_WIDTH,
  getMaxAllowed: () => {
    if (isDual.value) {
      return Math.max(MIN_DUAL_SIDE_PX, getDualAvailableWidth() - MIN_CENTER_WIDTH)
    }
    const total = workbenchMainRef.value?.clientWidth ?? window.innerWidth
    const occupiedRight = rightVisible.value ? rightWidth.value + SASH_WIDTH : 0
    return Math.min(520, total - ACTIVITY_BAR_WIDTH - SASH_WIDTH - occupiedRight - 340)
  },
})

const rightSash = useSplitResize({
  side: 'right',
  getWidth: () => effectiveRightWidth.value,
  setWidth: (nextPx) => {
    if (isDual.value) {
      setDualSideRatio(nextPx / getDualAvailableWidth())
    } else {
      setRightWidth(nextPx)
    }
  },
  minWidth: MIN_DUAL_SIDE_PX,
  maxWidth: 680,
  defaultWidth: DEFAULT_RIGHT_WIDTH,
  getMaxAllowed: () => {
    if (isDual.value) {
      return Math.max(MIN_DUAL_SIDE_PX, getDualAvailableWidth() - MIN_CENTER_WIDTH)
    }
    const total = workbenchMainRef.value?.clientWidth ?? window.innerWidth
    const occupiedLeft = leftVisible.value ? leftWidth.value + SASH_WIDTH : 0
    return Math.min(520, total - ACTIVITY_BAR_WIDTH - SASH_WIDTH - occupiedLeft - 340)
  },
})

function handleResetLeftSash() {
  if (isDual.value) setDualSideRatio(DEFAULT_DUAL_SIDE_RATIO)
  else leftSash.resetWidth()
}

function handleResetRightSash() {
  if (isDual.value) setDualSideRatio(DEFAULT_DUAL_SIDE_RATIO)
  else rightSash.resetWidth()
}

// Directional transition name when switching the 3 mobile dock tabs
const dockTransitionName = computed(() =>
  mobileTabDirection.value === 'left' ? 'dock-slide-left' : 'dock-slide-right',
)

// ============================================================================
// Mobile Left Push-Drawer Gesture (1:1 Horizontal Drag + Velocity Snap)
// ============================================================================
// Mobile Left Push-Drawer Gesture (1:1 Horizontal Drag + Continuous rAF Tween)
// Uses a continuous cubic-bezier(0.22, 1, 0.36, 1) rAF tween rather than toggling
// CSS `transition: none` <-> `transition: transform`, completely eliminating
// iOS Safari WebKit's 1-frame CoreAnimation layer flash on finger release!
// ============================================================================
const isDraggingDrawer = ref(false)
const drawerProgress = ref(0)

let gestureActive = false
let gestureLocked: 'none' | 'horizontal' | 'vertical' = 'none'
let gestureStartX = 0
let gestureStartY = 0
let gestureStartProgress = 0
let gestureLastX = 0
let gestureLastTime = 0
let gestureVelocityX = 0
let suppressNextClick = false
let suppressClickTimer: number | null = null
let tweenRafId: number | null = null

const DRAWER_ANIM_MS = 340

/** Fast analytic approximation of CSS cubic-bezier(0.22, 1, 0.36, 1) */
function easeNonlinear(t: number): number {
  const x = Math.max(0, Math.min(1, t))
  // Solve B_x(u) = x via 4 Newton iterations, then evaluate B_y(u)
  let u = x
  for (let i = 0; i < 4; i++) {
    const inv = 1 - u
    const bx = 3 * inv * inv * u * 0.22 + 3 * inv * u * u * 0.36 + u * u * u
    const dbx = 3 * inv * inv * 0.22 + 6 * inv * u * (0.36 - 0.22) + 3 * u * u * (1 - 0.36)
    if (Math.abs(dbx) < 1e-5) break
    u = Math.max(0, Math.min(1, u - (bx - x) / dbx))
  }
  const inv = 1 - u
  return 3 * inv * inv * u * 1.0 + 3 * inv * u * u * 1.0 + u * u * u
}

function stopDrawerTween() {
  if (tweenRafId !== null) {
    window.cancelAnimationFrame(tweenRafId)
    tweenRafId = null
  }
}

function animateDrawerTo(target: number) {
  stopDrawerTween()
  const from = drawerProgress.value
  const delta = target - from
  if (Math.abs(delta) < 0.002) {
    drawerProgress.value = target
    return
  }
  const duration = Math.max(140, Math.round(DRAWER_ANIM_MS * Math.min(1, Math.abs(delta) * 1.15 + 0.25)))
  const startTime = performance.now()

  const step = (now: number) => {
    const elapsed = now - startTime
    const p = Math.min(1, elapsed / duration)
    drawerProgress.value = from + delta * easeNonlinear(p)
    if (p < 1) {
      tweenRafId = window.requestAnimationFrame(step)
    } else {
      tweenRafId = null
      drawerProgress.value = target
    }
  }
  tweenRafId = window.requestAnimationFrame(step)
}

watch(mobileDrawerOpen, (open) => {
  if (isDraggingDrawer.value) return
  animateDrawerTo(open ? 1 : 0)
})

function blockHorizontalTouchScroll(e: TouchEvent) {
  if (gestureLocked === 'horizontal' && e.cancelable) {
    e.preventDefault()
  }
}

const mobileDrawerWidth = computed(() => {
  return Math.min(340, Math.max(264, Math.round(viewportWidth.value * 0.84)))
})

const drawerTransformStyle = computed(() => {
  const offset = ((drawerProgress.value - 1) * mobileDrawerWidth.value).toFixed(2)
  return {
    width: `${mobileDrawerWidth.value}px`,
    transform: `translate3d(${offset}px, 0, 0)`,
  }
})

const pushedMainTransformStyle = computed(() => {
  const offset = (drawerProgress.value * mobileDrawerWidth.value).toFixed(2)
  return {
    transform: `translate3d(${offset}px, 0, 0)`,
  }
})

function onMobilePointerDown(e: PointerEvent) {
  if (!isMobile.value || e.button !== 0) return
  if (mobileSheet.value !== null) return
  const target = e.target as HTMLElement | null
  // Ignore interactive chart card, floating dock, active bottom sheet, and form inputs
  // so horizontal chart scrubbing/zooming never conflicts with the global drawer swipe.
  if (
    target?.closest(
      '[data-chart-interactive], .floating-tab-dock, .mobile-action-sheet, .mobile-sheet-backdrop, input, textarea, select',
    )
  ) {
    return
  }

  gestureActive = true
  gestureLocked = 'none'
  gestureStartX = e.clientX
  gestureStartY = e.clientY
  gestureLastX = e.clientX
  gestureLastTime = performance.now()
  gestureVelocityX = 0
  gestureStartProgress = drawerProgress.value

  window.addEventListener('pointermove', onMobilePointerMove, { passive: false })
  window.addEventListener('pointerup', onMobilePointerUp)
  window.addEventListener('pointercancel', onMobilePointerUp)
}

function onMobilePointerMove(e: PointerEvent) {
  if (!gestureActive) return
  const dx = e.clientX - gestureStartX
  const dy = e.clientY - gestureStartY

  if (gestureLocked === 'none') {
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return
    if (Math.abs(dx) > Math.abs(dy) * 1.35) {
      if ((!mobileDrawerOpen.value && dx > 0) || (mobileDrawerOpen.value && dx < 0)) {
        gestureLocked = 'horizontal'
        stopDrawerTween()
        gestureStartProgress = drawerProgress.value
        isDraggingDrawer.value = true
        window.addEventListener('touchmove', blockHorizontalTouchScroll, { passive: false })
        window.getSelection?.()?.removeAllRanges()
      } else {
        cleanupDrawerGesture()
        return
      }
    } else {
      gestureLocked = 'vertical'
      cleanupDrawerGesture()
      return
    }
  }

  if (gestureLocked === 'horizontal') {
    if (e.cancelable) e.preventDefault()
    const now = performance.now()
    const dt = Math.max(1, now - gestureLastTime)
    gestureVelocityX = (e.clientX - gestureLastX) / dt
    gestureLastX = e.clientX
    gestureLastTime = now

    const rawProgress = gestureStartProgress + dx / mobileDrawerWidth.value
    drawerProgress.value = Math.max(0, Math.min(1, rawProgress))
  }
}

function cleanupDrawerGesture() {
  gestureActive = false
  gestureLocked = 'none'
  window.removeEventListener('pointermove', onMobilePointerMove)
  window.removeEventListener('pointerup', onMobilePointerUp)
  window.removeEventListener('pointercancel', onMobilePointerUp)
  window.removeEventListener('touchmove', blockHorizontalTouchScroll)
}

function onMobilePointerUp() {
  if (!gestureActive) return
  const wasHorizontal = gestureLocked === 'horizontal'
  const progress = drawerProgress.value
  const vx = gestureVelocityX

  cleanupDrawerGesture()
  isDraggingDrawer.value = false

  if (!wasHorizontal) return

  suppressNextClick = true
  if (suppressClickTimer !== null) window.clearTimeout(suppressClickTimer)
  suppressClickTimer = window.setTimeout(() => {
    suppressNextClick = false
    suppressClickTimer = null
  }, 240)

  const shouldOpen = vx > 0.35 ? true : vx < -0.35 ? false : progress >= 0.38
  const target = shouldOpen ? 1 : 0
  if (mobileDrawerOpen.value !== shouldOpen) {
    setMobileDrawerOpen(shouldOpen)
  } else {
    animateDrawerTo(target)
  }
}

function onMobileClickCapture(e: MouseEvent) {
  if (!suppressNextClick) return
  suppressNextClick = false
  if (suppressClickTimer !== null) {
    window.clearTimeout(suppressClickTimer)
    suppressClickTimer = null
  }
  e.preventDefault()
  e.stopPropagation()
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    if (e.shiftKey) toggleRightPanel()
    else toggleLeftPanel()
  } else if (e.key === 'Escape' && isMobile.value) {
    if (mobileSheet.value) closeMobileSheet()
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
  cleanupDrawerGesture()
  stopDrawerTween()
  if (suppressClickTimer !== null) window.clearTimeout(suppressClickTimer)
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
  <div
    v-if="isMobile"
    class="mobile-shell shape-rect"
    @pointerdown="onMobilePointerDown"
    @click.capture="onMobileClickCapture"
  >
    <!-- Left Push-Drawer (Exact CatsOnPlains Layout: Far-Left ActivityBar + Panel Content) -->
    <aside
      class="mobile-drawer shape-rect"
      :class="{ dragging: isDraggingDrawer }"
      :style="drawerTransformStyle"
      :aria-hidden="!mobileDrawerOpen && !isDraggingDrawer"
      aria-label="物质库与设置侧边栏"
    >
      <ActivityBar />
      <div class="mobile-drawer-content shape-rect">
        <Transition name="panel-fade" mode="out-in">
          <DrugLibraryPanel v-if="mobileDrawerSection === 'library'" key="drawer-library" />
          <SettingsPanel v-else key="drawer-settings" />
        </Transition>
      </div>
    </aside>

    <!-- Main Pushed Stage (TitleBar + Animated 3-Tab Stage + Floating Dock + Smooth Scrim) -->
    <div
      class="mobile-main-stage shape-rect"
      :class="{ dragging: isDraggingDrawer }"
      :style="pushedMainTransformStyle"
    >
      <TitleBar />

      <div v-if="error" class="error-banner shape-rect">
        引擎初始化失败：{{ error }}
      </div>

      <!-- Animated 3-Tab Content Stage -->
      <div class="mobile-content-stage shape-rect">
        <Transition :name="dockTransitionName" mode="out-in">
          <!-- Tab 1: Concentration Curve -->
          <div v-if="mobileTab === 'curve'" key="tab-curve" class="mobile-tab-view">
            <CustomScrollArea class="mobile-scroll">
              <div class="mobile-tab-pad">
                <CurveWorkspace />
              </div>
            </CustomScrollArea>
          </div>

          <!-- Tab 2: Records (Dose History | Medication Plans) -->
          <div v-else-if="mobileTab === 'records'" key="tab-records" class="mobile-tab-view">
            <div class="mobile-sub-switcher shape-rect">
              <SlidingSegmentedControl
                v-model="mobileRecordsSubTab"
                :options="mobileRecordsOptions"
                size="md"
                surface="activity"
                full-width
                aria-label="切换记录或方案"
              />
            </div>
            <div class="mobile-panel-body">
              <Transition name="panel-fade" mode="out-in">
                <DoseHistoryPanel v-if="mobileRecordsSubTab === 'history'" key="rec-history" hide-header />
                <PlanListPanel v-else key="rec-plans" hide-header />
              </Transition>
            </div>
          </div>

          <!-- Tab 3: Blood Lab Calibration -->
          <div v-else key="tab-calibration" class="mobile-tab-view">
            <RightPanel hide-header calibration-only />
          </div>
        </Transition>

        <!-- Floating Fixed-Width 3-Item Capsule Tab Dock -->
        <MobileTabDock />
      </div>

      <!-- Scrim over pushed main stage (Always mounted for CatsOnPlains nonlinear opacity fade) -->
      <div
        class="drawer-scrim"
        :class="{ active: drawerProgress > 0.02, dragging: isDraggingDrawer }"
        :style="{ opacity: drawerProgress * 0.28 }"
        @click="setMobileDrawerOpen(false)"
      />
    </div>

    <!-- Mobile Slide-Up Bottom Sheet for Data Creation & Editing -->
    <MobileActionSheet />
  </div>

  <!-- ==================== DUAL-PANE (641–1080px: [1|2] <-> [2|3]) & DESKTOP (> 1080px: [1|2|3]) WORKBENCH ==================== -->
  <div v-else class="workbench-shell shape-rect">
    <TitleBar />

    <div ref="workbenchMainRef" class="workbench-main shape-rect">
      <ActivityBar />

      <!-- Panel 1: Left Sidebar (Same-level SplitPane in both Dual-Pane [1|2] and Desktop [1|2|3]) -->
      <div
        class="split-pane left-pane shape-rect"
        :class="{
          collapsed: !leftShown,
          'no-transition': leftSash.isDragging.value,
        }"
        :style="
          leftShown
            ? { width: `${effectiveLeftWidth}px`, minWidth: `${effectiveMinSideWidth}px` }
            : {}
        "
        :aria-hidden="!leftShown"
      >
        <div
          class="pane-slide-inner left-inner"
          :style="{ width: `${effectiveLeftWidth}px`, minWidth: `${effectiveMinSideWidth}px` }"
        >
          <LeftSidebar />
        </div>
      </div>

      <!-- Draggable Sash 1 (Between Panel 1 & Panel 2) -->
      <div
        class="split-sash shape-rect"
        :class="{
          collapsed: !leftShown,
          dragging: leftSash.isDragging.value,
        }"
        role="separator"
        aria-orientation="vertical"
        :title="isDual ? '拖动调节 1-2 / 2-3 共享分屏比例 · 双击恢复 40/60' : '拖动调整左侧面板宽度 · 双击重置'"
        @pointerdown="leftSash.startDrag"
        @dblclick="handleResetLeftSash"
      >
        <span class="sash-handle" />
      </div>

      <!-- Panel 2: Center Multi-Tab Workspace -->
      <main class="center-stage shape-rect">
        <TabBar />
        <div v-if="error" class="error-banner shape-rect">
          引擎初始化失败：{{ error }}
        </div>
        <CenterWorkspace />
      </main>

      <!-- Draggable Sash 2 (Between Panel 2 & Panel 3) -->
      <div
        class="split-sash shape-rect"
        :class="{
          collapsed: !rightShown,
          dragging: rightSash.isDragging.value,
        }"
        role="separator"
        aria-orientation="vertical"
        :title="isDual ? '拖动调节 2-3 / 1-2 共享分屏比例 · 双击恢复 40/60' : '拖动调整右侧面板宽度 · 双击重置'"
        @pointerdown="rightSash.startDrag"
        @dblclick="handleResetRightSash"
      >
        <span class="sash-handle" />
      </div>

      <!-- Panel 3: Right Calibration & Inspector Panel (Same-level SplitPane in both Dual-Pane [2|3] and Desktop [1|2|3]) -->
      <div
        class="split-pane right-pane shape-rect"
        :class="{
          collapsed: !rightShown,
          'no-transition': rightSash.isDragging.value,
        }"
        :style="
          rightShown
            ? { width: `${effectiveRightWidth}px`, minWidth: `${effectiveMinSideWidth}px` }
            : {}
        "
        :aria-hidden="!rightShown"
      >
        <div
          class="pane-slide-inner right-inner"
          :style="{ width: `${effectiveRightWidth}px`, minWidth: `${effectiveMinSideWidth}px` }"
        >
          <RightPanel />
        </div>
      </div>
    </div>

    <StatusBar />
  </div>

  <!-- Global Flat Pill Toast -->
  <div
    v-if="toast"
    class="valence-toast shape-pill"
    :class="{ 'is-error': toast.tone === 'error' }"
    role="status"
    @click="dismiss"
  >
    {{ toast.text }}
  </div>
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

.workbench-main {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
  overflow: hidden;
}

.center-stage {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--bg-base);
}

.split-pane {
  height: 100%;
  flex: 0 0 auto;
  overflow: hidden;
  opacity: 1;
  transition:
    width 0.36s var(--ease-nonlinear),
    min-width 0.36s var(--ease-nonlinear),
    opacity 0.28s var(--ease-nonlinear);
}

.split-pane.no-transition,
.split-pane.no-transition .pane-slide-inner {
  transition: none !important;
}

.split-pane.collapsed {
  width: 0 !important;
  min-width: 0 !important;
  flex-shrink: 0;
  opacity: 0;
  pointer-events: none;
}

.pane-slide-inner {
  height: 100%;
  max-width: 100%;
  transform: translateX(0);
  transition: transform 0.36s var(--ease-nonlinear);
}

.left-pane.collapsed .left-inner {
  max-width: none;
  transform: translateX(-28px);
}

.right-pane.collapsed .right-inner {
  max-width: none;
  transform: translateX(28px);
}

.split-sash {
  position: relative;
  width: 10px;
  min-width: 10px;
  height: 100%;
  cursor: col-resize;
  background-color: var(--bg-activity);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  z-index: 10;
  touch-action: none;
  overflow: hidden;
  opacity: 1;
  transition:
    width 0.36s var(--ease-nonlinear),
    min-width 0.36s var(--ease-nonlinear),
    opacity 0.24s var(--ease-nonlinear),
    background-color 0.2s var(--ease-nonlinear);
}

.split-sash.collapsed {
  width: 0;
  min-width: 0;
  opacity: 0;
  pointer-events: none;
}

.sash-handle {
  width: 4px;
  height: 52px;
  border-radius: 2px;
  background-color: var(--sash-handle);
  transition:
    width 0.26s var(--ease-nonlinear),
    height 0.28s var(--ease-nonlinear),
    border-radius 0.26s var(--ease-nonlinear),
    background-color 0.22s var(--ease-nonlinear);
}

.split-sash:hover,
.split-sash.dragging {
  background-color: var(--accent-primary-soft);
}

.split-sash:hover .sash-handle,
.split-sash.dragging .sash-handle {
  width: 10px;
  height: 92px;
  border-radius: 0px;
  background-color: var(--accent-primary);
}

.error-banner {
  padding: 8px 14px;
  background-color: var(--accent-danger-soft);
  color: var(--accent-danger-text);
  font-size: var(--ui-font-md);
  font-weight: 700;
}

/* ==================== PHONE PUSH-DRAWER + FLOATING DOCK SHELL (CatsOnPlains Exact) ==================== */
.mobile-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background-color: var(--bg-base);
  touch-action: pan-y;
}

.mobile-drawer {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  background-color: var(--bg-surface);
  border-right: 1px solid var(--divider-hairline);
  will-change: transform;
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

.mobile-drawer-content {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.mobile-main-stage {
  position: relative;
  width: 100%;
  height: 100%;
  z-index: 10;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-base);
  will-change: transform;
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

.drawer-scrim {
  position: absolute;
  inset: 0;
  background-color: #000000;
  opacity: 0;
  pointer-events: none;
  z-index: 50;
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

.drawer-scrim.active {
  pointer-events: auto;
}

.drawer-scrim.dragging {
  transition: none;
}

.mobile-content-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--bg-base);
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
  padding: 12px 12px 92px 12px;
}

.mobile-sub-switcher {
  padding: 8px 12px;
  background-color: var(--bg-surface);
  border-bottom: 1px solid var(--divider-hairline);
  display: flex;
  flex-shrink: 0;
}

.mobile-panel-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ==================== MOBILE DOCK TAB SWITCH ANIMATIONS ==================== */
.dock-slide-left-enter-active,
.dock-slide-left-leave-active,
.dock-slide-right-enter-active,
.dock-slide-right-leave-active {
  transition:
    opacity 0.2s var(--ease-nonlinear),
    transform 0.24s var(--ease-nonlinear);
}

.dock-slide-left-enter-from {
  opacity: 0;
  transform: translateX(18px);
}

.dock-slide-left-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}

.dock-slide-right-enter-from {
  opacity: 0;
  transform: translateX(-18px);
}

.dock-slide-right-leave-to {
  opacity: 0;
  transform: translateX(14px);
}
</style>
