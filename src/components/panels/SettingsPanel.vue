<script setup lang="ts">
import { computed, ref } from 'vue'
import { VlIcon, VlPalettePicker, VlScrollArea, VlSegmentedControl, VlSwitch, type LocalePreference, type SegmentOption } from '@valance-ui/vue'
import { useThemeMode, type ThemePreference, type AccentScheme } from '../../composables/useThemeMode'
import { useAppPreferences } from '../../composables/useAppPreferences'
import { useWorkbench } from '../../composables/useWorkbench'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useSettingsData } from '../../composables/useSettingsData'
import { useReminders } from '../../composables/useReminders'
import { useTvpI18n } from '../../i18n'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const { t, locale, localePreference, localeOptions, setLocale } = useTvpI18n()
const { showJournalDrugs, setShowJournalDrugs } = useAppPreferences()

const localeSegOptions = computed<SegmentOption<LocalePreference>[]>(() =>
  localeOptions.value.map((o) => ({ value: o.value, label: o.label })),
)

const {
  themePreference,
  resolvedTheme,
  accentScheme,
  activeLightBgHex,
  activeDarkBgHex,
  setThemePreference,
  setAccentScheme,
} = useThemeMode()

const { isMobile, isDual, editingDoseId, resetSplitLayout, openCreditsTab } = useWorkbench()
const { doses, selectDose } = useDoseHistory()
const {
  isStandalone,
  isIOS,
  canInstall,
  notificationSupported,
  notificationPermission,
  requestNotificationPermission,
  sendTestNotification,
  promptInstallPWA,
} = useReminders()

const {
  weightDisplay,
  savedDirName,
  dirPermissionGranted,
  fsSupported,
  importInput,
  importing,
  exporting,
  syncMessage,
  onWeightInput,
  saveWeight,
  syncToFolder,
  reauthorizeDir,
  doExport,
  triggerImport,
  doImport,
  clearAllRecords,
} = useSettingsData()

const confirmClearAll = ref(false)

const themeOptions = computed<SegmentOption<ThemePreference>[]>(() => [
  { value: 'system', label: t.value.settings.themeOptions.system },
  { value: 'light', label: t.value.settings.themeOptions.light },
  { value: 'dark', label: t.value.settings.themeOptions.dark },
])

const accentOptions = computed<SegmentOption<AccentScheme>[]>(() => [
  { value: 'default', label: t.value.settings.accentOptions.default },
  { value: 'swapped', label: t.value.settings.accentOptions.swapped },
])

async function handleClearAllRecords() {
  if (!confirmClearAll.value) {
    confirmClearAll.value = true
    return
  }
  await clearAllRecords()
  selectDose(null)
  editingDoseId.value = null
  confirmClearAll.value = false
}
</script>

<template>
  <div class="settings-panel shape-rect">
    <div v-if="!hideHeader" class="panel-header shape-rect">
      <span class="panel-title">{{ t.settings.title }}</span>
      <span class="panel-badge shape-pill">PREFERENCES</span>
    </div>

    <VlScrollArea class="settings-scroll">
      <div class="settings-body">
        <!-- Interface Language -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.languageLabel }}</span>
            <span class="item-meta">{{ t.settings.languageSub }}</span>
          </div>
          <VlSegmentedControl
            :model-value="localePreference"
            :options="localeSegOptions"
            variant="morph-grid"
            :columns="2"
            :aria-label="t.settings.languageLabel"
            @update:model-value="(val) => setLocale(val)"
          />
        </section>

        <!-- Theme Mode -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.themeModeLabel }}</span>
            <span class="item-meta">
              {{ resolvedTheme === 'light' ? activeLightBgHex : activeDarkBgHex }}
            </span>
          </div>
          <VlSegmentedControl
            :model-value="themePreference"
            :options="themeOptions"
            variant="morph-grid"
            :aria-label="t.settings.themeModeLabel"
            @select="(val, ev) => setThemePreference(val, ev)"
          />
        </section>

        <!-- Accent Swap -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.accentSwapLabel }}</span>
            <span class="item-meta">
              {{ accentScheme === 'default' ? t.settings.accentPairDefault : t.settings.accentPairSwapped }}
            </span>
          </div>
          <VlSegmentedControl
            :model-value="accentScheme"
            :options="accentOptions"
            variant="morph-grid"
            :aria-label="t.settings.accentSwapLabel"
            @select="(val, ev) => setAccentScheme(val, ev)"
          />
        </section>

        <!-- Color Palette / Monet / Pride -->
        <section class="setting-item">
          <VlPalettePicker compact />
        </section>

        <!-- Body Weight -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.weightLabel }}</span>
            <span class="item-meta">{{ t.settings.weightMeta }}</span>
          </div>
          <div class="weight-row">
            <div class="flat-input-box" style="flex: 1">
              <input
                type="number"
                step="any"
                min="10"
                max="400"
                class="flat-input"
                :value="weightDisplay"
                @input="onWeightInput"
                @change="saveWeight"
              />
            </div>
            <button type="button" class="flat-btn primary" @click="saveWeight">
              {{ t.settings.weightSave }}
            </button>
          </div>
        </section>

        <!-- Journal Substance Library Visibility Toggle -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ locale === 'en' ? 'Journal Library' : 'Journal 物质库' }}</span>
          </div>
          <VlSwitch
            :model-value="showJournalDrugs"
            :label="locale === 'en' ? 'Show Journal substances' : '显示 Journal 类物质'"
            @update:model-value="setShowJournalDrugs"
          />
        </section>

        <!-- PWA & Medication Reminder Notifications -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.pwaTitle }}</span>
            <span class="item-meta">
              {{
                !notificationSupported
                  ? t.settings.pwaNeedInstall
                  : notificationPermission === 'granted'
                    ? t.settings.pwaGranted
                    : notificationPermission === 'denied'
                      ? t.settings.pwaDenied
                      : t.settings.pwaOff
              }}
            </span>
          </div>

          <div class="seg-row">
            <button
              type="button"
              class="flat-btn primary"
              @click="requestNotificationPermission"
            >
              <VlIcon name="bell" :size="13" />
              <span>{{ notificationPermission === 'granted' ? t.settings.pwaEnabledBtn : t.settings.pwaEnableBtn }}</span>
            </button>

            <button
              type="button"
              class="flat-btn secondary"
              @click="sendTestNotification"
            >
              <span>{{ t.settings.pwaTestBtn }}</span>
            </button>
          </div>

          <button
            v-if="canInstall"
            type="button"
            class="flat-btn"
            @click="promptInstallPWA"
          >
            <VlIcon name="download" :size="13" />
            <span>{{ t.settings.pwaInstallBtn }}</span>
          </button>

          <div v-if="isStandalone" class="flat-hint">
            {{ t.settings.pwaStandaloneHint }}
          </div>
          <div v-else-if="isIOS" class="flat-hint">
            {{ t.settings.pwaIosHint }}
          </div>
          <div v-else class="flat-hint">
            {{ t.settings.pwaDesktopHint }}
          </div>
        </section>

        <!-- Local Directory Sync (Desktop) -->
        <section v-if="fsSupported" class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.dirSyncLabel }}</span>
            <span class="item-meta">{{ savedDirName ? (dirPermissionGranted ? t.settings.dirGranted : t.settings.dirPending) : 'OPFS' }}</span>
          </div>
          <button type="button" class="flat-btn secondary" @click="syncToFolder">
            <VlIcon name="folder-open" :size="13" />
            <span>{{ t.settings.dirPickBtn }}</span>
          </button>
          <button
            v-if="savedDirName && !dirPermissionGranted"
            type="button"
            class="flat-btn"
            @click="reauthorizeDir"
          >
            {{ t.settings.dirReauthBtn }}
          </button>
          <div v-if="savedDirName" class="flat-hint">
            {{ t.settings.dirPathPrefix(savedDirName) }}
          </div>
        </section>

        <!-- JSON Backup -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.backupLabel }}</span>
            <span class="item-meta">{{ t.settings.backupMeta }}</span>
          </div>
          <div class="seg-row">
            <button type="button" class="flat-btn primary" :disabled="exporting" @click="doExport">
              <VlIcon name="download" :size="13" />
              <span>{{ exporting ? t.settings.exporting : t.settings.exportBtn }}</span>
            </button>
            <button type="button" class="flat-btn" :disabled="importing" @click="triggerImport">
              <VlIcon name="upload" :size="13" />
              <span>{{ importing ? t.settings.importing : t.settings.importBtn }}</span>
            </button>
            <input
              ref="importInput"
              type="file"
              accept=".json,application/json"
              style="display: none"
              @change="doImport"
            />
          </div>
          <div v-if="syncMessage" class="sync-note">{{ syncMessage }}</div>
        </section>

        <!-- Clear All Dose Records -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.clearAllLabel }}</span>
            <span class="item-meta">{{ t.settings.clearAllCount(doses.length) }}</span>
          </div>

          <div v-if="confirmClearAll" class="seg-row">
            <button type="button" class="flat-btn" @click="confirmClearAll = false">
              {{ t.settings.cancelBtn }}
            </button>
            <button
              type="button"
              class="flat-btn danger"
              :disabled="doses.length === 0"
              @click="handleClearAllRecords"
            >
              <VlIcon name="trash" :size="13" />
              <span>{{ t.settings.confirmClearBtn }}</span>
            </button>
          </div>

          <button
            v-else
            type="button"
            class="flat-btn danger"
            :disabled="doses.length === 0"
            @click="handleClearAllRecords"
          >
            <VlIcon name="trash" :size="13" />
            <span>{{ t.settings.deleteAllBtn }}</span>
          </button>

          <div class="flat-hint">
            {{ t.settings.clearAllWarn }}
          </div>
        </section>

        <!-- Reset Split Layout (Desktop 3-pane & Dual-pane) -->
        <section v-if="!isMobile" class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ isDual ? t.settings.splitDualLabel : t.settings.splitDesktopLabel }}</span>
            <span class="item-meta">{{ t.settings.splitMeta }}</span>
          </div>
          <button type="button" class="flat-btn secondary" @click="resetSplitLayout">
            <VlIcon name="reset" :size="13" />
            <span>{{ isDual ? t.settings.resetDualBtn : t.settings.resetDesktopBtn }}</span>
          </button>
        </section>

        <!-- Acknowledgments & Open-Source Citations -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ t.settings.creditsLabel }}</span>
            <span class="item-meta">{{ t.settings.creditsMeta }}</span>
          </div>
          <div class="credits-summary shape-rect">
            <div class="credits-row"><strong>{{ t.settings.creditsDataRow }}</strong><span>{{ t.settings.creditsDataVal }}</span></div>
            <div class="credits-row"><strong>{{ t.settings.creditsStackRow }}</strong><span>{{ t.settings.creditsStackVal }}</span></div>
          </div>
          <button type="button" class="flat-btn secondary" @click="openCreditsTab">
            <VlIcon name="book" :size="13" />
            <span>{{ t.settings.viewCreditsBtn }}</span>
          </button>
        </section>
      </div>
    </VlScrollArea>
  </div>
</template>

<style scoped>
.settings-panel {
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

.panel-badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 9px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.settings-scroll {
  flex: 1;
  min-height: 0;
}

.settings-body {
  padding: 0 var(--pane-pad) calc(24px + env(safe-area-inset-bottom, 0px)) var(--pane-pad);
  display: flex;
  flex-direction: column;
}

.setting-item {
  padding: 13px 0;
  border-top: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting-item:first-child {
  border-top: none;
  padding-top: 6px;
}

.item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.item-label {
  font-size: var(--ui-font-md);
  font-weight: 700;
  color: var(--text-primary);
}

.item-meta {
  font-size: var(--ui-font-sm);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.seg-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.seg-row.three {
  grid-template-columns: 1fr 1fr 1fr;
}

.seg-option {
  height: var(--ui-row-height);
  border-radius: 0px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 6px;
  font-size: var(--ui-font-md);
  font-weight: 700;
  white-space: nowrap;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  transition:
    border-radius 0.34s var(--ease-nonlinear),
    background-color 0.24s var(--ease-nonlinear),
    color 0.24s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .seg-option:hover {
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }
}

.seg-option.active {
  border-radius: calc(var(--ui-row-height) / 2);
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
}

.weight-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sync-note {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  color: var(--accent-primary-text);
}

.credits-summary {
  padding: 8px 10px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-secondary);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.credits-row {
  display: flex;
  flex-direction: column;
  gap: 1px;
  font-size: var(--ui-font-xs);
  line-height: 1.45;
  color: var(--text-muted);
}

.credits-row strong {
  color: var(--text-primary);
  font-weight: 700;
}
</style>
