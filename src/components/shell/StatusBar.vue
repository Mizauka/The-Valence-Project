<script setup lang="ts">
import { computed } from 'vue'
import { VlStatusBar } from '@valance-ui/vue'
import { useThemeMode } from '../../composables/useThemeMode'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useCalibration } from '../../composables/useCalibration'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useSettingsData } from '../../composables/useSettingsData'
import { useTvpI18n } from '../../i18n'

const { t } = useTvpI18n()
const { themePreference, resolvedTheme, activeLightBgHex, activeDarkBgHex } = useThemeMode()
const { doses } = useDoseHistory()
const { model, labCount } = useCalibration()
const sim = useSimulation()
const eff = useEffectSimulation()
const { weight } = useSettingsData()

const themeStatusLabel = computed(() => {
  const hex =
    resolvedTheme.value === 'light'
      ? t.value.statusBar.lightHex(activeLightBgHex.value)
      : t.value.statusBar.darkHex(activeDarkBgHex.value)
  return themePreference.value === 'system' ? `${t.value.statusBar.followSystem} · ${hex}` : hex
})
</script>

<template>
  <VlStatusBar brand="VALENCE">
    <template #left>
      <span class="status-item version-pill shape-pill">
        {{ model === 'ou-kalman' ? t.statusBar.ouKalman : t.statusBar.ratio }}
      </span>

      <span class="status-item">
        <template v-if="eff.hasEffectDoses.value && sim.rawResults.value.length > 0">
          {{ t.statusBar.pkAndEff(sim.rawResults.value.length, eff.effectSeries.value.length) }}
        </template>
        <template v-else-if="eff.hasEffectDoses.value">
          {{ t.statusBar.effOnly(eff.effectSeries.value.length) }}
        </template>
        <template v-else>
          {{ t.statusBar.pkOnly(sim.rawResults.value.length) }}
        </template>
      </span>

      <span class="status-item muted">
        {{ t.statusBar.dosesAndLabs(doses.length, labCount) }}
      </span>
    </template>

    <template #right>
      <span class="status-item progress-pill shape-pill">
        {{ t.statusBar.weightChip(weight) }}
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
