import type { AccentScheme, ThemePreference } from '../composables/useThemeMode'

export interface CreditEntryText {
  id: string
  title: string
  subtitle: string
  url?: string
  description: string
  tags: string[]
}

export interface TvpMessages {
  meta: {
    documentTitle: string
  }
  nav: {
    mobileDock: { curve: string; records: string; calibration: string }
    mobileSubTabs: { history: string; plans: string }
    activity: {
      library: string
      history: string
      plans: string
      credits: string
      settings: string
    }
    aria: {
      mobileDrawer: string
      leftSidebar: string
      rightPanel: string
      activityBar: string
      tabBar: string
      mobileMainPager: string
      mobileRecordsSwitch: string
      mobileRecordsPager: string
      mobileDock: string
    }
  }
  app: {
    sashDual: string
    sashLeft: string
    sashRight: string
  }
  titleBar: {
    mobile: {
      curvePk: string
      curveEffect: string
      curveBoth: string
      recordsHistory: string
      recordsPlans: string
      calibration: string
    }
    desktop: {
      recordsSuffix: (count: number) => string
      fallbackRecords: (count: number) => string
    }
    quickActions: {
      newPlan: string
      addLab: string
      logDose: string
    }
    leftTitleMobile: string
    leftTitleDesktop: string
    rightTitleDesktop: string
    cycleLocaleTitle: string
  }
  tabBar: {
    cleanTabs: string
    cleanTabsTitle: string
  }
  tabs: {
    curve: string
    addDose: string
    planNew: string
    planEdit: (name?: string) => string
    customDrugNew: string
    customDrugEdit: (name: string) => string
    creditsTitle: string
    creditsMobileTitle: string
    editLab: string
    addLab: string
    editDose: string
  }
  statusBar: {
    ouKalman: string
    ratio: string
    pkAndEff: (pkCount: number, effCount: number) => string
    effOnly: (effCount: number) => string
    pkOnly: (pkCount: number) => string
    dosesAndLabs: (doses: number, labs: number) => string
    weightChip: (weight: number) => string
    followSystem: string
    lightHex: (hex: string) => string
    darkHex: (hex: string) => string
  }
  errors: {
    engineInitPrefix: string
    engineInitFallback: string
    simulationFailed: string
    invalidJson: string
    fsUnsupported: string
    unknownError: string
    saveFailed: string
  }
  drugSources: {
    all: string
    hrt: string
    custom: string
    journal: string
  }
  routes: Record<string, string>
  effectPhases: {
    upcoming: string
    onset: string
    comeup: string
    peak: string
    offset: string
    after: string
    over: string
  }
  hrtDrugNames: Record<string, string>
  history: {
    title: string
    recordBtn: string
    recordBtnTitle: string
    searchPlaceholder: string
    timelineLabel: string
    countText: (count: number) => string
    emptyFiltered: string
    emptyDefault: string
    emptyDesc: string
    loadMore: (remaining: number) => string
    uncategorized: string
  }
  library: {
    title: string
    customBtn: string
    customBtnTitle: string
    searchPlaceholder: string
    filterAria: string
    emptyTitle: string
    loadMore: (remaining: number) => string
  }
  plans: {
    title: string
    newBtn: string
    searchPlaceholder: string
    clearSearchTitle: string
    savedLabel: string
    countText: (count: number) => string
    emptyTitle: string
    emptyDesc: string
    unnamed: string
    dosesCountDesc: (count: number) => string
    applyTitle: string
    deleteTitle: string
    appliedToast: (name: string, count: number) => string
    emptyPlanToast: string
    deletedToast: (name: string) => string
    savedToast: (name: string) => string
  }
  rightPanel: {
    tabs: { calibration: string; inspector: string }
    modeSwitchAria: string
    addBtn: string
    collapseBtn: string
    posteriorModel: string
    modelAria: string
    models: { ratio: string; ouKalman: string }
    modelDesc: { ouKalman: string; ratio: string }
    labFormTitleEdit: string
    labFormTitleAdd: string
    labTimeLabel: string
    concLabel: string
    concPlaceholder: string
    unitLabel: string
    groupLabel: string
    groupPlaceholder: string
    labHint: string
    allGroups: string
    updateLabBtn: string
    saveLabBtn: string
    labRecordsCount: (count: number) => string
    clearLabsBtn: string
    labsEmptyHint: string
    deleteRecordTitle: string
    unselectedDoseTitle: string
    unselectedDoseDesc: string
    doseAmountLabel: (unit: string) => string
    routeLabel: string
    doseTimeLabel: string
    saveChangesBtn: string
    confirmDeleteBtn: string
    deleteBtn: string
    toasts: {
      labUpdated: string
      labAdded: string
      labDeleted: string
      labsCleared: string
      doseUpdated: string
      doseDeleted: string
    }
  }
  settings: {
    title: string
    languageLabel: string
    languageSub: string
    themeModeLabel: string
    themeOptions: Record<ThemePreference, string>
    accentSwapLabel: string
    accentPairDefault: string
    accentPairSwapped: string
    accentOptions: Record<AccentScheme, string>
    weightLabel: string
    weightMeta: string
    weightSave: string
    pwaTitle: string
    pwaNeedInstall: string
    pwaGranted: string
    pwaDenied: string
    pwaOff: string
    pwaEnabledBtn: string
    pwaEnableBtn: string
    pwaTestBtn: string
    pwaInstallBtn: string
    pwaStandaloneHint: string
    pwaIosHint: string
    pwaDesktopHint: string
    dirSyncLabel: string
    dirGranted: string
    dirPending: string
    dirPickBtn: string
    dirReauthBtn: string
    dirPathPrefix: (name: string) => string
    backupLabel: string
    backupMeta: string
    exporting: string
    exportBtn: string
    importing: string
    importBtn: string
    clearAllLabel: string
    clearAllCount: (count: number) => string
    cancelBtn: string
    confirmClearBtn: string
    deleteAllBtn: string
    clearAllWarn: string
    splitDualLabel: string
    splitDesktopLabel: string
    splitMeta: string
    resetDualBtn: string
    resetDesktopBtn: string
    creditsLabel: string
    creditsMeta: string
    creditsDataRow: string
    creditsDataVal: string
    creditsStackRow: string
    creditsStackVal: string
    viewCreditsBtn: string
    toasts: {
      weightUpdated: (v: number) => string
      weightInvalid: string
      syncPicking: string
      syncedTo: (dir: string) => string
      syncFailed: (msg: string) => string
      reauthSuccess: string
      reauthFailed: string
      exported: string
      exportFailed: string
      importedStats: (doses: number, drugs: number, labs: number) => string
      importFailed: (msg: string) => string
      clearedCount: (count: number) => string
      noDosesToClear: string
      planDue: (name: string) => string
      planSummaryMore: (summary: string, count: number) => string
      reminderNotifTitle: (name: string) => string
      defaultPlanName: string
      notifUnsupported: string
      notifGranted: string
      notifDenied: string
      notifTestTitle: string
      notifTestBody: string
      notifTestSent: string
      notifTestFailed: string
      installAccepted: string
    }
  }
  curve: {
    calibratedBadge: string
    peakText: (peak: string, time: string) => string
    effectPeakText: (peakPct: number, peakTime: string, overTime: string) => string
    recentTitle: string
    recentCount: (count: number) => string
  }
  valenceChart: {
    windows: { day: string; week: string; month: string; all: string }
    pkChip: string
    timeRangeAria: string
    resetViewTitle: string
    resetView: string
    refreshTitle: string
    exportTitle: string
    exportCsv: string
    exportJson: string
    exportTxt: string
    nowLabel: string
    calTag: string
    measuredTooltip: (name: string, rawText: string) => string
    emptyTitle: string
    emptyDesc: string
    emptyCta: string
    scrubberTitle: string
    calibratedLegend: string
    chartHint: string
    monthTick: (month: number) => string
    refreshedToast: string
    noDataExportToast: string
    exportedToast: (format: string) => string
    txtHeader: (ts: string) => string
    txtLine: (name: string, current: string, unit: string, peak: string, peakTime: string, calVal: string | null) => string
  }
  effectChart: {
    windows: { day: string; h48: string; week: string; all: string }
    chip: string
    timeRangeAria: string
    resetViewTitle: string
    resetView: string
    refreshTitle: string
    exportTitle: string
    exportCsv: string
    exportJson: string
    nowLabel: string
    yAxisLabel: string
    etaOnset: (dur: string) => string
    etaPeak: (dur: string) => string
    etaOver: (dur: string) => string
    emptyTitle: string
    emptyDesc: string
    emptyCta: string
    scrubberTitle: string
    exactDurationLegend: string
    pkDerivedLegend: string
    chartHint: string
    refreshedToast: string
    noDataExportToast: string
    exportedToast: (format: string) => string
    duration: {
      min: (m: number) => string
      dayHour: (d: number, h: number) => string
      day: (d: number) => string
      hourMin: (h: number, m: number) => string
      hour: (h: number) => string
    }
  }
  doseForm: {
    title: string
    autoConvertBadge: string
    applyPlanTitle: string
    applyPlanTip: string
    presetCount: (count: number) => string
    searchPlaceholder: string
    clearSearchTitle: string
    loadMore: (remaining: number) => string
    planPrefix: (name: string) => string
    planSub: (count: number) => string
    cancelPreset: string
    amountLabel: (unit: string) => string
    routeLabel: string
    planTimeLabel: string
    quickNow: string
    quick30m: string
    quick1h: string
    quick12h: string
    savingBtn: string
    savePlanBtn: (count: number) => string
    groupPrefix: (groupId: string) => string
    changeDrugBtn: string
    amountPlaceholder: string
    doseTimeLabel: string
    saveAndViewBtn: string
    emptyTitle: string
    emptyDesc: string
    appliedSingleToast: (name: string) => string
    appliedMultiToast: (name: string, count: number) => string
    recordedPatchRemove: (name: string) => string
    recordedDose: (name: string, amount: number, unit: string) => string
    savedBatchToast: (name: string, count: number) => string
    dockSheetTitle: string
  }
  doseEdit: {
    amountLabel: (unit: string) => string
    routeLabel: string
    timeLabel: string
    confirmDelete: string
    deleteBtn: string
    saveBtn: string
    updatedToast: string
    deletedToast: string
  }
  routeExtras: {
    trackedOnlyNote: string
    patchRemoveNote: string
    slTierLabel: string
    tiers: { quick: string; casual: string; standard: string; strict: string }
    slCustomLabel: string
    slCustomPlaceholder: string
    gelSiteLabel: string
    gelSites: { arm: string; thigh: string; scrotal: string }
    releaseRateLabel: string
    releaseRateSpecified: string
    releaseRateExample: string
    wearDurationLabel: string
    wearDefaultPlaceholder: (h: string) => string
  }
  customDrug: {
    updatedToast: string
    createdToast: string
    editTitle: string
    newTitle: string
    cancel: string
    saveBtn: string
    nameLabel: string
    namePlaceholder: string
    modelLabel: string
    modelOne: string
    modelTwo: string
    routeLabel: string
    doseUnitLabel: string
    concUnitLabel: string
    halfLifeLabel: string
    vdLabel: string
    kaLabel: string
    fLabel: string
    groupLabel: string
    groupPlaceholder: string
    mwLabel: string
    mwPlaceholder: string
    tagsTitle: string
    tagsDesc: string
    tagMarked: string
    tagAdd: string
    extraTagsLabel: string
    extraTagsPlaceholder: string
    commonDoseLabel: (unit: string) => string
    commonDosePlaceholder: string
    onsetH: string
    comeupH: string
    peakH: string
    offsetH: string
    autoPlaceholder: string
  }
  drugDetail: {
    params: Record<string, string>
    models: Record<string, string>
    deletedToast: (name: string) => string
    groupBadge: (groupId: string) => string
    journalBadge: string
    allometricBadge: string
    estimatedBadge: string
    recordBtn: string
    editBtn: string
    confirmDelete: string
    deleteBtn: string
    basicSection: string
    idKey: string
    doseUnitKey: string
    concUnitKey: string
    mwKey: string
    routesKey: string
    depotKey: string
    yes: string
    no: string
    pkSection: string
    routePkSection: string
    durationSection: string
    phaseOnset: string
    phaseComeup: string
    phasePeak: string
    phaseOffset: string
    phaseAfter: string
    phaseTotal: string
    sourceTitle: string
    sourceHrt: string
    sourceJournal: string
    sourceCustomWithEffect: string
    sourceCustomPkOnly: string
    creditsBtn: string
    missing: string
    secUnit: (v: number) => string
    minUnit: (v: number) => string
    hourUnit: (v: number) => string
  }
  planEditor: {
    savedToast: (name: string) => string
    editTitle: string
    newTitle: string
    cancel: string
    saveBtn: string
    infoHeader: (count: number) => string
    nameLabel: string
    namePlaceholder: string
    descLabel: string
    descPlaceholder: string
    reminderTitle: string
    reminderOn: string
    reminderOff: string
    reminderTimeLabel: string
    reminderIntervalLabel: string
    doseSummary: (amount: number, unit: string, route: string, interval: number, duration: number) => string
    emptyDosesHint: string
    addDrugHeader: string
    searchPlaceholder: string
    clearSearchTitle: string
    emptyDrugs: string
    amountLabel: (unit: string) => string
    amountPlaceholder: string
    routeLabel: string
    intervalLabel: string
    durationLabel: string
    addBtn: (name: string) => string
  }
  credits: {
    title: string
    badge: string
    intro: string
    sectionPharm: string
    visitBtn: string
    sectionOss: string
    homeBtn: string
    disclaimer: string
    pharmacologicSources: CreditEntryText[]
    openSourcePackages: CreditEntryText[]
  }
}
