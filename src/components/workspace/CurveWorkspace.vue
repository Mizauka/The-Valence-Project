<script setup lang="ts">
import { computed } from 'vue'
import ValenceChart from '../chart/ValenceChart.vue'
import EffectChart from '../chart/EffectChart.vue'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useWorkbench } from '../../composables/useWorkbench'
import { formatConcentration, formatDoseAmount, formatRouteLabel } from '../../engine'
import { formatCompactDateTime } from '../../composables/useDateTime'

const sim = useSimulation()
const eff = useEffectSimulation()
const { doses } = useDoseHistory()
const { isMobile, openDoseInspector } = useWorkbench()

const hasEffects = computed(() => eff.hasEffectDoses.value)
const showPkSection = computed(() => !hasEffects.value || sim.rawResults.value.length > 0)

const summaryTiles = computed(() =>
  sim.summaries.value.map(s => ({
    key: s.name,
    name: s.zhName || s.name,
    hasCalibration: s.hasCalibration,
    currentText: formatConcentration(s.calibratedCurrent ?? s.current, s.unit),
    peakText: formatConcentration(s.calibratedPeak ?? s.peak, s.unit),
    peakTime: formatCompactDateTime(s.peakTimeH * 3_600_000),
  })),
)

const effectTiles = computed(() =>
  eff.effectSummaries.value.map(s => ({
    drugId: s.drugId,
    name: s.zhName || s.name,
    phaseLabel: s.phaseLabel,
    phase: s.phase,
    currentPct: Math.round(s.currentIntensity * 100),
    peakPct: Math.round(s.peakIntensity * 100),
    peakTime: formatCompactDateTime(s.peakTimeH * 3_600_000),
    overTime: formatCompactDateTime(s.overTimeH * 3_600_000),
  })),
)

const recentDoses = computed(() =>
  [...doses.value].sort((a, b) => b.timestamp - a.timestamp).slice(0, 6),
)
</script>

<template>
  <div class="curve-workspace">
    <!-- 1. HRT / PK Blood Concentration Chart FIRST -->
    <template v-if="showPkSection">
      <ValenceChart />

      <section v-if="summaryTiles.length" class="kpi-grid">
        <div v-for="(tile, idx) in summaryTiles" :key="tile.key" class="kpi-tile shape-rect">
          <span
            class="kpi-accent shape-rect"
            :style="{ backgroundColor: idx % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)' }"
          />
          <div class="kpi-top">
            <div class="kpi-title-wrap">
              <span class="kpi-name">{{ tile.name }}</span>
              <span v-if="tile.hasCalibration" class="kpi-badge shape-pill">已校准</span>
            </div>
            <strong class="kpi-value">{{ tile.currentText }}</strong>
          </div>
          <div class="kpi-sub">
            峰值 {{ tile.peakText }} · {{ tile.peakTime }}
          </div>
        </div>
      </section>
    </template>

    <!-- 2. Journal / `journal`-Tagged Subjective Perceived Effect Curve SECOND -->
    <template v-if="hasEffects">
      <EffectChart />

      <section v-if="effectTiles.length" class="kpi-grid">
        <div v-for="tile in effectTiles" :key="tile.drugId" class="kpi-tile shape-rect">
          <span
            class="kpi-accent shape-rect"
            style="background-color: var(--accent-secondary)"
          />
          <div class="kpi-top">
            <div class="kpi-title-wrap">
              <span class="kpi-name">{{ tile.name }}</span>
              <span class="kpi-badge effect shape-pill" :data-phase="tile.phase">{{ tile.phaseLabel }}</span>
            </div>
            <strong class="kpi-value">{{ tile.currentPct }}%</strong>
          </div>
          <div class="kpi-sub">
            峰值 {{ tile.peakPct }}% ({{ tile.peakTime }}) · 消退 {{ tile.overTime }}
          </div>
        </div>
      </section>
    </template>

    <!-- Mobile Quick Recent Doses Strip -->
    <section v-if="isMobile && recentDoses.length" class="recent-section shape-rect">
      <div class="recent-header">
        <span class="recent-title">近期用药</span>
        <span class="recent-count">{{ recentDoses.length }} 条</span>
      </div>

      <div class="recent-list">
        <button
          v-for="d in recentDoses"
          :key="d.dose_id"
          type="button"
          class="recent-row shape-rect"
          @click="openDoseInspector(d.dose_id)"
        >
          <span class="recent-name">{{ d.drugName }}</span>
          <span class="recent-meta">
            {{ formatDoseAmount(d.display_amount) }} {{ d.display_unit }} · {{ formatRouteLabel(d.route_of_administration) }}
          </span>
          <span class="recent-time">{{ formatCompactDateTime(d.timestamp * 1000) }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.curve-workspace {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}

.kpi-tile {
  position: relative;
  padding: 9px 12px 9px 14px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.kpi-accent {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
}

.kpi-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.kpi-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.kpi-name {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kpi-badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 7px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
  white-space: nowrap;
  flex-shrink: 0;
}

.kpi-badge.effect[data-phase='peak'] {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.kpi-value {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
}

.kpi-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.recent-section {
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
}

.recent-header {
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  background-color: var(--bg-activity);
}

.recent-title {
  font-size: var(--ui-font-sm);
  font-weight: 800;
  color: var(--text-primary);
}

.recent-count {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.recent-list {
  display: flex;
  flex-direction: column;
}

.recent-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--divider-hairline);
  text-align: left;
}

.recent-name {
  font-size: var(--ui-font-md);
  font-weight: 700;
  color: var(--text-primary);
}

.recent-meta {
  font-size: var(--ui-font-sm);
  color: var(--text-secondary);
  flex: 1;
}

.recent-time {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
</style>
