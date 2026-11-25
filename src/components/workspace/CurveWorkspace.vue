<script setup lang="ts">
import { computed } from 'vue'
import ValenceChart from '../chart/ValenceChart.vue'
import { useSimulation } from '../../composables/useSimulation'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useWorkbench } from '../../composables/useWorkbench'
import { formatConcentration, formatDoseAmount, formatRouteLabel } from '../../engine'
import { formatCompactDateTime } from '../../composables/useDateTime'

const sim = useSimulation()
const { doses } = useDoseHistory()
const { isMobile, openDoseInspector } = useWorkbench()

const summaryTiles = computed(() =>
  sim.summaries.value.map(s => ({
    name: s.name,
    hasCalibration: s.hasCalibration,
    currentText: formatConcentration(s.calibratedCurrent ?? s.current, s.unit),
    peakText: formatConcentration(s.calibratedPeak ?? s.peak, s.unit),
    peakTime: formatCompactDateTime(s.peakTimeH * 3_600_000),
  })),
)

const recentDoses = computed(() =>
  [...doses.value].sort((a, b) => b.timestamp - a.timestamp).slice(0, 6),
)
</script>

<template>
  <div class="curve-workspace">
    <!-- Custom Flat Geometric SVG Chart -->
    <ValenceChart />

    <!-- Flat KPI Summary Strip -->
    <section v-if="summaryTiles.length" class="kpi-grid">
      <div v-for="(tile, idx) in summaryTiles" :key="tile.name" class="kpi-tile shape-rect">
        <span
          class="kpi-accent shape-rect"
          :style="{ backgroundColor: idx % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)' }"
        />
        <div class="kpi-head">
          <span class="kpi-name">{{ tile.name }}</span>
          <span v-if="tile.hasCalibration" class="kpi-badge shape-pill">已校准</span>
        </div>
        <div class="kpi-value">{{ tile.currentText }}</div>
        <div class="kpi-sub">
          当前估算 · 峰值 {{ tile.peakText }} ({{ tile.peakTime }})
        </div>
      </div>
    </section>

    <!-- Mobile Quick Recent Doses Strip (no duplicate + button; tap row to edit) -->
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
  gap: 14px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}

.kpi-tile {
  position: relative;
  padding: 12px 14px 12px 16px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-accent {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
}

.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-name {
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-secondary);
}

.kpi-badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 8px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.kpi-value {
  font-size: 20px;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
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
  height: 36px;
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
  padding: 9px 12px;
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
