<script setup lang="ts">
import { computed } from 'vue'
import { VlStatusBar } from '@valance-ui/vue'
import { useThemeMode } from '../../composables/useThemeMode'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useCalibration } from '../../composables/useCalibration'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useSettingsData } from '../../composables/useSettingsData'

const { themePreference, resolvedTheme, activeLightBgHex, activeDarkBgHex } = useThemeMode()
const { doses } = useDoseHistory()
const { model, labCount } = useCalibration()
const sim = useSimulation()
const eff = useEffectSimulation()
const { weight } = useSettingsData()

const themeStatusLabel = computed(() => {
  const hex = resolvedTheme.value === 'light' ? `亮色 ${activeLightBgHex.value}` : `暗色 ${activeDarkBgHex.value}`
  return themePreference.value === 'system' ? `跟随系统 · ${hex}` : hex
})
</script>

<template>
  <VlStatusBar brand="VALENCE">
    <template #left>
      <span class="status-item version-pill shape-pill">
        {{ model === 'ou-kalman' ? 'OU-Kalman' : '比率插值' }}
      </span>

      <span class="status-item">
        <template v-if="eff.hasEffectDoses.value && sim.rawResults.value.length > 0">
          {{ sim.rawResults.value.length }} PK · {{ eff.effectSeries.value.length }} 药效
        </template>
        <template v-else-if="eff.hasEffectDoses.value">
          {{ eff.effectSeries.value.length }} 条药效曲线
        </template>
        <template v-else>
          {{ sim.rawResults.value.length }} 条曲线
        </template>
      </span>

      <span class="status-item muted">
        {{ doses.length }} 次给药 · {{ labCount }} 次血检
      </span>
    </template>

    <template #right>
      <span class="status-item progress-pill shape-pill">
        体重 {{ weight }} kg
      </span>

      <span class="status-item mode-item">
        <span class="mode-dot shape-circle" />
        {{ themeStatusLabel }}
      </span>
    </template>
  </VlStatusBar>
</template>

<style scoped>
.status-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.status-item.muted {
  color: var(--text-muted);
}

.version-pill {
  padding: 1px 8px;
  font-weight: 700;
  font-size: 10px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.progress-pill {
  padding: 1px 9px;
  font-weight: 700;
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.mode-dot {
  width: 7px;
  height: 7px;
  background-color: var(--accent-primary);
}

@media (max-width: 760px) {
  .mode-item {
    display: none;
  }
}
</style>
