<script setup lang="ts">
import { ref } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import CustomScrollArea from '../ui/CustomScrollArea.vue'
import { useThemeMode } from '../../composables/useThemeMode'
import { useWorkbench } from '../../composables/useWorkbench'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useSettingsData } from '../../composables/useSettingsData'
import { useReminders } from '../../composables/useReminders'

withDefaults(
  defineProps<{
    hideHeader?: boolean
  }>(),
  {
    hideHeader: false,
  },
)

const {
  themePreference,
  resolvedTheme,
  accentScheme,
  setThemePreference,
  setAccentScheme,
} = useThemeMode()

const { isMobile, isDual, editingDoseId, resetSplitLayout } = useWorkbench()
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
      <span class="panel-title">设置与数据</span>
      <span class="panel-badge shape-pill">PREFERENCES</span>
    </div>

    <CustomScrollArea class="settings-scroll">
      <div class="settings-body">
        <!-- Theme Mode -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">外观模式</span>
            <span class="item-meta">
              {{ resolvedTheme === 'light' ? '#FAF7F2' : '#273033' }}
            </span>
          </div>
          <div class="seg-row three">
            <button
              type="button"
              class="seg-option"
              :class="{ active: themePreference === 'system' }"
              @click="setThemePreference('system', $event)"
            >
              系统
            </button>
            <button
              type="button"
              class="seg-option"
              :class="{ active: themePreference === 'light' }"
              @click="setThemePreference('light', $event)"
            >
              亮色
            </button>
            <button
              type="button"
              class="seg-option"
              :class="{ active: themePreference === 'dark' }"
              @click="setThemePreference('dark', $event)"
            >
              暗色
            </button>
          </div>
        </section>

        <!-- Accent Swap -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">主题色对调</span>
            <span class="item-meta">
              {{ accentScheme === 'default' ? '主橘 · 辅青' : '主青 · 辅橘' }}
            </span>
          </div>
          <div class="seg-row">
            <button
              type="button"
              class="seg-option"
              :class="{ active: accentScheme === 'default' }"
              @click="setAccentScheme('default', $event)"
            >
              默认
            </button>
            <button
              type="button"
              class="seg-option"
              :class="{ active: accentScheme === 'swapped' }"
              @click="setAccentScheme('swapped', $event)"
            >
              对调
            </button>
          </div>
        </section>

        <!-- Body Weight -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">生理体重 (kg)</span>
            <span class="item-meta">用于 Vd 换算</span>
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
              保存
            </button>
          </div>
        </section>

        <!-- PWA & Medication Reminder Notifications -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">PWA 与用药提醒通知</span>
            <span class="item-meta">
              {{
                !notificationSupported
                  ? '需安装 PWA'
                  : notificationPermission === 'granted'
                    ? '已授权推送'
                    : notificationPermission === 'denied'
                      ? '已拒绝'
                      : '未开启'
              }}
            </span>
          </div>

          <div class="seg-row">
            <button
              type="button"
              class="flat-btn primary"
              @click="requestNotificationPermission"
            >
              <IconGlyph name="bell" :size="13" />
              <span>{{ notificationPermission === 'granted' ? '通知已启用' : '开启提醒通知' }}</span>
            </button>

            <button
              type="button"
              class="flat-btn secondary"
              @click="sendTestNotification"
            >
              <span>测试</span>
            </button>
          </div>

          <button
            v-if="canInstall"
            type="button"
            class="flat-btn"
            @click="promptInstallPWA"
          >
            <IconGlyph name="download" :size="13" />
            <span>安装 Valence 到桌面 / 主屏幕</span>
          </button>

          <div v-if="isStandalone" class="flat-hint">
            当前正以独立 PWA 模式运行，周期方案到达设定时间后将自动推送提醒。
          </div>
          <div v-else-if="isIOS" class="flat-hint">
            iOS Safari 请点击底部「分享」→「添加到主屏幕」，从主屏幕打开即可支持离线运行与用药推送通知。
          </div>
          <div v-else class="flat-hint">
            支持 PWA 离线安装；在「周期方案」中开启定时提醒后，到达设定时间将发送系统通知。
          </div>
        </section>

        <!-- Local Directory Sync (Desktop) -->
        <section v-if="fsSupported" class="setting-item">
          <div class="item-head">
            <span class="item-label">本地目录同步</span>
            <span class="item-meta">{{ savedDirName ? (dirPermissionGranted ? '已授权' : '待授权') : 'OPFS' }}</span>
          </div>
          <button type="button" class="flat-btn secondary" @click="syncToFolder">
            <IconGlyph name="folder-open" :size="13" />
            <span>选择同步文件夹</span>
          </button>
          <button
            v-if="savedDirName && !dirPermissionGranted"
            type="button"
            class="flat-btn"
            @click="reauthorizeDir"
          >
            重新授权目录
          </button>
          <div v-if="savedDirName" class="flat-hint">
            同步路径：{{ savedDirName }}/data/
          </div>
        </section>

        <!-- JSON Backup -->
        <section class="setting-item">
          <div class="item-head">
            <span class="item-label">JSON 数据备份</span>
            <span class="item-meta">全量导入导出</span>
          </div>
          <div class="seg-row">
            <button type="button" class="flat-btn primary" :disabled="exporting" @click="doExport">
              <IconGlyph name="download" :size="13" />
              <span>{{ exporting ? '导出中…' : '导出' }}</span>
            </button>
            <button type="button" class="flat-btn" :disabled="importing" @click="triggerImport">
              <IconGlyph name="upload" :size="13" />
              <span>{{ importing ? '导入中…' : '导入' }}</span>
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
            <span class="item-label">清空用药记录</span>
            <span class="item-meta">当前 {{ doses.length }} 条</span>
          </div>

          <div v-if="confirmClearAll" class="seg-row">
            <button type="button" class="flat-btn" @click="confirmClearAll = false">
              取消
            </button>
            <button
              type="button"
              class="flat-btn danger"
              :disabled="doses.length === 0"
              @click="handleClearAllRecords"
            >
              <IconGlyph name="trash" :size="13" />
              <span>确认清空全部</span>
            </button>
          </div>

          <button
            v-else
            type="button"
            class="flat-btn danger"
            :disabled="doses.length === 0"
            @click="handleClearAllRecords"
          >
            <IconGlyph name="trash" :size="13" />
            <span>删除所有用药记录</span>
          </button>

          <div class="flat-hint">
            将永久删除全部历史给药记录（不影响物质库、周期方案与自定义物质）；建议先导出 JSON 备份。
          </div>
        </section>

        <!-- Reset Split Layout (Desktop 3-pane & Dual-pane) -->
        <section v-if="!isMobile" class="setting-item">
          <div class="item-head">
            <span class="item-label">{{ isDual ? '双栏分屏比例' : '三栏分屏布局' }}</span>
            <span class="item-meta">双击滑块也可重置</span>
          </div>
          <button type="button" class="flat-btn secondary" @click="resetSplitLayout">
            <IconGlyph name="reset" :size="13" />
            <span>{{ isDual ? '恢复 4 / 6 默认比例' : '恢复默认三栏比例' }}</span>
          </button>
        </section>
      </div>
    </CustomScrollArea>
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
</style>
