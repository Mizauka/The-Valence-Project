import { ref, computed } from 'vue'
import type { DockSheetDetent } from '@valance-ui/vue'
import type { DrugRecord, LabResult } from '../engine'
import { getDrugPrimaryName, getTvpMessages } from '../i18n'

export type ActivitySection = 'history' | 'library' | 'plans' | 'colors' | 'help' | 'credits' | 'settings'
export type RightPanelTab = 'calibration' | 'inspector'
export type ViewportTier = 'phone' | 'dual' | 'desktop'
export type DualActiveSide = 'left' | 'right' | 'none'

export type MobileTab = 'curve' | 'records' | 'calibration' | 'help'
export type MobileRecordsSubTab = 'history' | 'plans'
export type MobileDrawerSection = 'library' | 'colors' | 'credits' | 'settings'
export type MobileDockDetent = DockSheetDetent
export type MobileSheetKind =
  | 'add-dose'
  | 'edit-dose'
  | 'edit-lab'
  | 'drug-detail'
  | 'plan-editor'
  | 'custom-drug'
  | 'credits'

export interface MobileSheetState {
  kind: MobileSheetKind
  title: string
  drugId?: string
}

export type WorkspaceTabKind = 'curve' | 'add-dose' | 'drug-detail' | 'plan-editor' | 'custom-drug' | 'credits' | 'help'

export interface WorkspaceTab {
  id: string
  kind: WorkspaceTabKind
  title: string
  subtitle?: string
  pinned?: boolean
  drugId?: string
}

const STATE_STORAGE_KEY = 'valence-workbench-state-v4'

/**
 * 3-tier responsive breakpoints:
 *  - <= 640px:        Phone shell (Push-Drawer + 3-item floating fixed-width Dock + Bottom Sheet)
 *  - 641px – 1080px:  Dual-pane workbench ([1 | 2] or [2 | 3] mutually exclusive, mirrored split ratio)
 *  - > 1080px:        Full 3-pane workbench ([1 | 2 | 3])
 */
export const PHONE_MAX_WIDTH = 640
export const DUAL_PANE_MAX_WIDTH = 1080

export const DEFAULT_LEFT_WIDTH = 292
export const DEFAULT_RIGHT_WIDTH = 304
export const MIN_LEFT_WIDTH = 236
export const MIN_RIGHT_WIDTH = 236

export const DEFAULT_DUAL_SIDE_RATIO = 0.4
export const MIN_DUAL_SIDE_RATIO = 0.24
export const MAX_DUAL_SIDE_RATIO = 0.65

interface PersistedLayout {
  leftWidth: number
  rightWidth: number
  leftVisible: boolean
  rightVisible: boolean
  dualSideRatio: number
  activitySection: ActivitySection
  rightTab: RightPanelTab
}

const CURVE_TAB: WorkspaceTab = {
  id: 'curve',
  kind: 'curve',
  title: getTvpMessages().tabs.curve,
  subtitle: 'PK',
  pinned: true,
}

const MOBILE_TAB_ORDER: Record<MobileTab, number> = {
  curve: 0,
  records: 1,
  calibration: 2,
  help: 3,
}

function detectTier(width: number): ViewportTier {
  if (width <= PHONE_MAX_WIDTH) return 'phone'
  if (width <= DUAL_PANE_MAX_WIDTH) return 'dual'
  return 'desktop'
}

const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const viewportTier = computed<ViewportTier>(() => detectTier(viewportWidth.value))
const isMobile = computed(() => viewportTier.value === 'phone')
const isPhone = isMobile
const isDual = computed(() => viewportTier.value === 'dual')
const isDesktop = computed(() => viewportTier.value === 'desktop')

// Mobile navigation state (2-in-1 Floating Dock + Left Push-Drawer + Bottom Action Sheet)
const mobileTab = ref<MobileTab>('curve')
const mobileTabDirection = ref<'left' | 'right'>('left')
const mobileRecordsSubTab = ref<MobileRecordsSubTab>('history')
const mobileDrawerOpen = ref(false)
const mobileDrawerSection = ref<MobileDrawerSection>('library')
const mobileSheet = ref<MobileSheetState | null>(null)
const mobileDockDetent = ref<MobileDockDetent>('docked')
const addDoseOpenNonce = ref(0)

// Dual-pane ([1|2] <-> [2|3]) state: shares one complementary side ratio
// e.g. 1=30%, 2=70% -> switch to 2-3 -> 2=70%, 3=30%
const dualSide = ref<DualActiveSide>('left')
const dualSideRatio = ref<number>(DEFAULT_DUAL_SIDE_RATIO)

// Desktop 3-panel persisted state
const leftWidth = ref(DEFAULT_LEFT_WIDTH)
const rightWidth = ref(DEFAULT_RIGHT_WIDTH)
const leftVisible = ref(true)
const rightVisible = ref(true)

const leftShown = computed(() => (isDual.value ? dualSide.value === 'left' : leftVisible.value))
const rightShown = computed(() => (isDual.value ? dualSide.value === 'right' : rightVisible.value))

const activitySection = ref<ActivitySection>('history')
const rightTab = ref<RightPanelTab>('calibration')

const openTabs = ref<WorkspaceTab[]>([CURVE_TAB])
const activeTabId = ref<string>('curve')

const addDosePresetDrugId = ref<string | null>(null)
const addDosePresetPlanId = ref<string | null>(null)
const editingDoseId = ref<string | null>(null)
const editingLab = ref<LabResult | null>(null)
const editingCustomDrug = ref<DrugRecord | null>(null)

let hydrated = false
let resizeWatcherAttached = false

function persistLayout() {
  if (typeof localStorage === 'undefined' || !hydrated) return
  const payload: PersistedLayout = {
    leftWidth: leftWidth.value,
    rightWidth: rightWidth.value,
    leftVisible: leftVisible.value,
    rightVisible: rightVisible.value,
    dualSideRatio: dualSideRatio.value,
    activitySection: activitySection.value,
    rightTab: rightTab.value,
  }
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // ignore storage errors
  }
}

function initViewportWatcher() {
  if (resizeWatcherAttached || typeof window === 'undefined') return
  resizeWatcherAttached = true
  const sync = () => {
    const prevTier = viewportTier.value
    viewportWidth.value = window.innerWidth
    const nextTier = viewportTier.value
    if (prevTier !== nextTier) {
      if (nextTier !== 'phone') {
        mobileDrawerOpen.value = false
      }
      if (nextTier === 'dual' && prevTier === 'desktop') {
        // Carry over whichever side was visible, preferring left (1-2) when both were open
        if (leftVisible.value) dualSide.value = 'left'
        else if (rightVisible.value) dualSide.value = 'right'
        else dualSide.value = 'none'
      }
    }
  }
  sync()
  window.addEventListener('resize', sync, { passive: true })
}

function ensureHydrated() {
  if (hydrated) return
  hydrated = true
  initViewportWatcher()
  if (typeof localStorage === 'undefined') return
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<PersistedLayout>
    if (typeof parsed.leftWidth === 'number' && parsed.leftWidth >= MIN_LEFT_WIDTH && parsed.leftWidth <= 520) {
      leftWidth.value = parsed.leftWidth
    }
    if (typeof parsed.rightWidth === 'number' && parsed.rightWidth >= MIN_RIGHT_WIDTH && parsed.rightWidth <= 520) {
      rightWidth.value = parsed.rightWidth
    }
    if (typeof parsed.leftVisible === 'boolean') leftVisible.value = parsed.leftVisible
    if (typeof parsed.rightVisible === 'boolean') rightVisible.value = parsed.rightVisible
    if (
      typeof parsed.dualSideRatio === 'number' &&
      parsed.dualSideRatio >= MIN_DUAL_SIDE_RATIO &&
      parsed.dualSideRatio <= MAX_DUAL_SIDE_RATIO
    ) {
      dualSideRatio.value = parsed.dualSideRatio
    }
    if (
      parsed.activitySection === 'history' ||
      parsed.activitySection === 'library' ||
      parsed.activitySection === 'plans' ||
      parsed.activitySection === 'colors' ||
      parsed.activitySection === 'help' ||
      parsed.activitySection === 'credits' ||
      parsed.activitySection === 'settings'
    ) {
      activitySection.value = parsed.activitySection
    }
    if (parsed.rightTab === 'calibration' || parsed.rightTab === 'inspector') {
      rightTab.value = parsed.rightTab
    }
  } catch {
    // ignore corrupt storage
  }
}

export function useWorkbench() {
  const activeTab = computed<WorkspaceTab>(() => {
    return openTabs.value.find(t => t.id === activeTabId.value) ?? CURVE_TAB
  })

  function openOrFocusTab(tab: WorkspaceTab) {
    const existing = openTabs.value.find(t => t.id === tab.id)
    if (existing) {
      existing.title = tab.title
      existing.subtitle = tab.subtitle
      existing.drugId = tab.drugId
    } else {
      openTabs.value = [...openTabs.value, tab]
    }
    activeTabId.value = tab.id
  }

  function selectTab(id: string) {
    if (openTabs.value.some(t => t.id === id)) {
      activeTabId.value = id
    }
  }

  function closeTab(id: string) {
    if (isMobile.value) {
      mobileSheet.value = null
      if (id === 'add-dose') {
        mobileDockDetent.value = 'docked'
      }
      return
    }
    const idx = openTabs.value.findIndex(t => t.id === id)
    if (idx === -1) return
    if (openTabs.value[idx]?.pinned) return
    const next = openTabs.value.filter(t => t.id !== id)
    openTabs.value = next
    if (activeTabId.value === id) {
      const fallback = next[Math.min(idx, next.length - 1)] ?? CURVE_TAB
      activeTabId.value = fallback.id
    }
  }

  function closeOtherTabs(keepId: string) {
    openTabs.value = openTabs.value.filter(t => t.pinned || t.id === keepId)
    activeTabId.value = openTabs.value.some(t => t.id === keepId) ? keepId : 'curve'
  }

  function setMobileTab(tab: MobileTab) {
    if (tab !== mobileTab.value) {
      mobileTabDirection.value =
        MOBILE_TAB_ORDER[tab] >= MOBILE_TAB_ORDER[mobileTab.value] ? 'left' : 'right'
      mobileTab.value = tab
    }
    mobileDrawerOpen.value = false
    mobileSheet.value = null
    mobileDockDetent.value = 'docked'
  }

  function setMobileDockDetent(detent: MobileDockDetent) {
    mobileDockDetent.value = detent
    if (detent !== 'docked' && mobileSheet.value !== null) {
      mobileSheet.value = null
    }
  }

  function setMobileDrawerOpen(open: boolean) {
    mobileDrawerOpen.value = open
  }

  function toggleMobileDrawer() {
    mobileDrawerOpen.value = !mobileDrawerOpen.value
  }

  function setMobileDrawerSection(section: MobileDrawerSection) {
    mobileDrawerSection.value = section
  }

  function closeMobileSheet() {
    mobileSheet.value = null
  }

  function openCurveTab() {
    if (isMobile.value) {
      mobileSheet.value = null
      mobileDrawerOpen.value = false
      mobileDockDetent.value = 'docked'
      if (mobileTab.value !== 'curve') {
        mobileTabDirection.value = 'right'
        mobileTab.value = 'curve'
      }
      return
    }
    activeTabId.value = 'curve'
  }

  function openAddDoseTab(presetDrugId?: string | null, presetPlanId?: string | null) {
    addDosePresetDrugId.value = presetDrugId ?? null
    addDosePresetPlanId.value = presetPlanId ?? null
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = null
      addDoseOpenNonce.value += 1
      mobileDockDetent.value = mobileDockDetent.value === 'full' ? 'full' : 'half'
      return
    }
    openOrFocusTab({
      id: 'add-dose',
      kind: 'add-dose',
      title: getTvpMessages().tabs.addDose,
      subtitle: 'DOSE',
    })
  }

  function openLabSheet(lab?: LabResult | null) {
    editingLab.value = lab ?? null
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = {
        kind: 'edit-lab',
        title: lab ? getTvpMessages().tabs.editLab : getTvpMessages().tabs.addLab,
      }
      return
    }
    rightTab.value = 'calibration'
    if (isDual.value) {
      dualSide.value = 'right'
    } else {
      rightVisible.value = true
      persistLayout()
    }
  }

  function openDrugDetailTab(drug: DrugRecord) {
    const localizedName = getDrugPrimaryName(drug)
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = { kind: 'drug-detail', title: localizedName, drugId: drug.drug_id }
      return
    }
    openOrFocusTab({
      id: `drug:${drug.drug_id}`,
      kind: 'drug-detail',
      title: localizedName,
      subtitle: drug.group_id || drug.source.toUpperCase(),
      drugId: drug.drug_id,
    })
  }

  function openPlanEditorTab(title = getTvpMessages().tabs.planEdit()) {
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = { kind: 'plan-editor', title }
      return
    }
    openOrFocusTab({
      id: 'plan-editor',
      kind: 'plan-editor',
      title,
      subtitle: 'PLAN',
    })
  }

  function openCustomDrugTab(drug?: DrugRecord | null) {
    editingCustomDrug.value = drug ?? null
    const msg = getTvpMessages().tabs
    const title = drug ? msg.customDrugEdit(getDrugPrimaryName(drug)) : msg.customDrugNew
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = { kind: 'custom-drug', title }
      return
    }
    openOrFocusTab({
      id: 'custom-drug',
      kind: 'custom-drug',
      title,
      subtitle: 'CUSTOM',
    })
  }

  function openCreditsTab() {
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = { kind: 'credits', title: getTvpMessages().tabs.creditsMobileTitle }
      return
    }
    openOrFocusTab({
      id: 'credits',
      kind: 'credits',
      title: getTvpMessages().tabs.creditsTitle,
      subtitle: 'CREDITS',
    })
  }

  function openHelpTab() {
    if (isMobile.value) {
      setMobileTab('help')
      return
    }
    openOrFocusTab({
      id: 'help',
      kind: 'help',
      title: '帮助与安全',
      subtitle: 'DDI',
    })
  }

  function openDoseInspector(doseId: string) {
    editingDoseId.value = doseId
    if (isMobile.value) {
      mobileDrawerOpen.value = false
      mobileSheet.value = { kind: 'edit-dose', title: getTvpMessages().tabs.editDose }
      return
    }
    rightTab.value = 'inspector'
    if (isDual.value) {
      // Smoothly transition from [1|2] to [2|3] keeping the mirrored ratio
      dualSide.value = 'right'
    } else {
      rightVisible.value = true
      persistLayout()
    }
  }

  function setActivitySection(section: ActivitySection) {
    if (isDual.value) {
      if (activitySection.value === section && dualSide.value === 'left') {
        dualSide.value = 'none'
      } else {
        activitySection.value = section
        dualSide.value = 'left'
      }
      persistLayout()
      return
    }

    if (activitySection.value === section && leftVisible.value) {
      leftVisible.value = false
    } else {
      activitySection.value = section
      leftVisible.value = true
    }
    persistLayout()
  }

  function toggleLeftPanel() {
    if (isDual.value) {
      dualSide.value = dualSide.value === 'left' ? 'none' : 'left'
      return
    }
    leftVisible.value = !leftVisible.value
    persistLayout()
  }

  function toggleRightPanel() {
    if (isDual.value) {
      dualSide.value = dualSide.value === 'right' ? 'none' : 'right'
      return
    }
    rightVisible.value = !rightVisible.value
    persistLayout()
  }

  function setRightTab(tab: RightPanelTab) {
    rightTab.value = tab
    persistLayout()
  }

  function setLeftWidth(w: number) {
    leftWidth.value = w
    persistLayout()
  }

  function setRightWidth(w: number) {
    rightWidth.value = w
    persistLayout()
  }

  function setDualSideRatio(ratio: number) {
    const clamped = Math.max(MIN_DUAL_SIDE_RATIO, Math.min(MAX_DUAL_SIDE_RATIO, ratio))
    dualSideRatio.value = Math.round(clamped * 1000) / 1000
    persistLayout()
  }

  function resetSplitLayout() {
    leftWidth.value = DEFAULT_LEFT_WIDTH
    rightWidth.value = DEFAULT_RIGHT_WIDTH
    leftVisible.value = true
    rightVisible.value = true
    dualSideRatio.value = DEFAULT_DUAL_SIDE_RATIO
    dualSide.value = 'left'
    persistLayout()
  }

  return {
    DEFAULT_LEFT_WIDTH,
    DEFAULT_RIGHT_WIDTH,
    MIN_LEFT_WIDTH,
    MIN_RIGHT_WIDTH,
    DEFAULT_DUAL_SIDE_RATIO,
    MIN_DUAL_SIDE_RATIO,
    MAX_DUAL_SIDE_RATIO,
    viewportWidth,
    viewportTier,
    isMobile,
    isPhone,
    isDual,
    isDesktop,
    mobileTab,
    mobileTabDirection,
    mobileRecordsSubTab,
    mobileDrawerOpen,
    mobileDrawerSection,
    mobileSheet,
    mobileDockDetent,
    addDoseOpenNonce,
    mobileSubView: mobileSheet,
    dualSide,
    dualSideRatio,
    leftWidth,
    rightWidth,
    leftVisible,
    rightVisible,
    leftShown,
    rightShown,
    activitySection,
    rightTab,
    openTabs,
    activeTabId,
    activeTab,
    addDosePresetDrugId,
    addDosePresetPlanId,
    editingDoseId,
    editingLab,
    editingCustomDrug,
    ensureHydrated,
    selectTab,
    closeTab,
    closeOtherTabs,
    setMobileTab,
    setMobileDockDetent,
    setMobileDrawerOpen,
    toggleMobileDrawer,
    setMobileDrawerSection,
    closeMobileSheet,
    closeMobileSubView: closeMobileSheet,
    openCurveTab,
    openAddDoseTab,
    openLabSheet,
    openDrugDetailTab,
    openPlanEditorTab,
    openCustomDrugTab,
    openCreditsTab,
    openHelpTab,
    openDoseInspector,
    setActivitySection,
    toggleLeftPanel,
    toggleRightPanel,
    setRightTab,
    setLeftWidth,
    setRightWidth,
    setDualSideRatio,
    resetSplitLayout,
  }
}
