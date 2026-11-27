<script setup lang="ts">
import { computed } from 'vue'
import ValenceChart from '../chart/ValenceChart.vue'
import EffectChart from '../chart/EffectChart.vue'
import { useSimulation } from '../../composables/useSimulation'
import { useEffectSimulation } from '../../composables/useEffectSimulation'
import { useDoseHistory } from '../../composables/useDoseHistory'
import { useWorkbench } from '../../composables/useWorkbench'
import {
  evaluateDoseSeverity,
  formatConcentration,
  formatDoseAmount,
  getDosageTiers,
  isEffectJournalDrug,
  mgToDoseUnit,
  type DoseSeverityTier,
  type DrugRecord,
} from '../../engine'
import { formatCompactDateTime } from '../../composables/useDateTime'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { useSubstanceColors, resolveSubstanceColorKey } from '../../composables/useSubstanceColors'
import { getWeightSync } from '../../services/engineStore'
import {
  getDrugPrimaryName,
  getLocalizedEffectPhaseLabel,
  getLocalizedRouteLabel,
  resolveDisplayDrugName,
  useTvpI18n,
} from '../../i18n'

const sim = useSimulation()
const eff = useEffectSimulation()
const { doses } = useDoseHistory()
const { allDrugs } = useDrugLibrary()
const { isMobile, openDoseInspector } = useWorkbench()
const { colorMap, getSubstanceColor } = useSubstanceColors()
const { t, locale } = useTvpI18n()

const hasEffects = computed(() => eff.hasEffectDoses.value)
const showPkSection = computed(() => !hasEffects.value || sim.rawResults.value.length > 0)

const TIER_LABELS: Record<DoseSeverityTier, { zh: string; en: string }> = {
  light: { zh: '轻', en: 'Light' },
  common: { zh: '常规', en: 'Common' },
  strong: { zh: '重', en: 'Strong' },
  danger: { zh: '危险', en: 'Danger' },
}

function buildDoseDotsBadge(drug: DrugRecord | undefined) {
  if (!drug || !isEffectJournalDrug(drug)) return null
  const matching = doses.value
    .filter(d => d.drug_id === drug.drug_id)
    .sort((a, b) => b.time_h - a.time_h)
  if (matching.length === 0) return null

  const latest = matching[0]!
  const nowH = Date.now() / 3_600_000
  const recent24h = matching.filter(d => nowH - d.time_h <= 24 && d.time_h <= nowH + 1)
  const relevant = recent24h.length > 0 ? recent24h : [latest]

  const tiers = getDosageTiers(drug, latest.route_of_administration)
  if (!tiers) return null

  const density = drug.parameters.density_g_per_ml ?? 1.0
  const weightKg = getWeightSync()
  let totalInTierUnit = 0
  for (const d of relevant) {
    totalInTierUnit += mgToDoseUnit(d.dose_amount, tiers.unit, density, weightKg)
  }
  const evalRes = evaluateDoseSeverity(totalInTierUnit, tiers)
  const visibleDots = Math.min(16, evalRes.dots)
  const overflowDots = Math.max(0, evalRes.dots - visibleDots)
  const isEn = locale.value === 'en'
  const tierLabel = isEn ? TIER_LABELS[evalRes.tier].en : TIER_LABELS[evalRes.tier].zh

  return {
    dots: visibleDots,
    overflowDots,
    color: evalRes.color,
    tier: evalRes.tier,
    tierLabel,
    amountText: `${formatDoseAmount(totalInTierUnit)} ${tiers.unit}`,
    dangerMultiple: evalRes.dangerRatio >= 1.5 ? `${evalRes.dangerRatio.toFixed(1)}×` : '',
  }
}

const summaryTiles = computed(() => {
  const _colorsRef = colorMap.value
  void _colorsRef
  return sim.summaries.value.map(s => {
    const matched = allDrugs.value.find(
      d => d.name === s.name || (s.zhName && d.zh_name === s.zhName) || d.group_id === s.name,
    )
    const colorKey = resolveSubstanceColorKey({ groupId: s.groupId, name: s.name })
    return {
      key: s.name,
      color: getSubstanceColor(colorKey),
      name: matched
        ? getDrugPrimaryName(matched, locale.value)
        : getDrugPrimaryName({ name: s.name, zhName: s.zhName }, locale.value),
      hasCalibration: s.hasCalibration,
      currentText: formatConcentration(s.calibratedCurrent ?? s.current, s.unit),
      peakText: formatConcentration(s.calibratedPeak ?? s.peak, s.unit),
      peakTime: formatCompactDateTime(s.peakTimeH * 3_600_000),
      doseSeverity: buildDoseDotsBadge(matched),
    }
  })
})

const effectTiles = computed(() => {
  const _colorsRef = colorMap.value
  void _colorsRef
  return eff.effectSummaries.value.map(s => {
    const matched = allDrugs.value.find(d => d.drug_id === s.drugId)
    const colorKey = resolveSubstanceColorKey({
      groupId: matched?.group_id || undefined,
      drugId: s.drugId,
      name: s.name,
    })
    return {
      drugId: s.drugId,
      color: getSubstanceColor(colorKey),
      name: getDrugPrimaryName({ drugId: s.drugId, name: s.name, zhName: s.zhName }, locale.value),
      phaseLabel: getLocalizedEffectPhaseLabel(s.phase, locale.value),
      phase: s.phase,
      currentPct: Math.round(s.currentIntensity * 100),
      peakPct: Math.round(s.peakIntensity * 100),
      peakTime: formatCompactDateTime(s.peakTimeH * 3_600_000),
      overTime: formatCompactDateTime(s.overTimeH * 3_600_000),
      doseSeverity: buildDoseDotsBadge(matched),
    }
  })
})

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
        <div v-for="tile in summaryTiles" :key="tile.key" class="kpi-tile shape-rect">
          <span
            class="kpi-accent shape-rect"
            :style="{ backgroundColor: tile.color }"
          />
          <div class="kpi-top">
            <div class="kpi-title-wrap">
              <span class="kpi-name">{{ tile.name }}</span>
              <span v-if="tile.hasCalibration" class="kpi-badge shape-pill">{{ t.curve.calibratedBadge }}</span>
            </div>
            <strong class="kpi-value">{{ tile.currentText }}</strong>
          </div>
          <div class="kpi-sub">
            {{ t.curve.peakText(tile.peakText, tile.peakTime) }}
          </div>
          <div v-if="tile.doseSeverity" class="dose-dots-row">
            <span class="dose-dots-group" :title="`${tile.doseSeverity.tierLabel} · ${tile.doseSeverity.amountText}`">
              <span
                v-for="n in tile.doseSeverity.dots"
                :key="n"
                class="dose-dot shape-circle"
                :style="{ backgroundColor: tile.doseSeverity.color }"
              />
              <span
                v-if="tile.doseSeverity.overflowDots > 0"
                class="dose-dot-more"
                :style="{ color: tile.doseSeverity.color }"
              >+{{ tile.doseSeverity.overflowDots }}</span>
            </span>
            <span class="dose-dots-label" :style="{ color: tile.doseSeverity.color }">
              {{ tile.doseSeverity.tierLabel }}<template v-if="tile.doseSeverity.dangerMultiple"> {{ tile.doseSeverity.dangerMultiple }}</template>
            </span>
            <span class="dose-dots-amt">{{ tile.doseSeverity.amountText }}</span>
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
            :style="{ backgroundColor: tile.color }"
          />
          <div class="kpi-top">
            <div class="kpi-title-wrap">
              <span class="kpi-name">{{ tile.name }}</span>
              <span class="kpi-badge effect shape-pill" :data-phase="tile.phase">{{ tile.phaseLabel }}</span>
            </div>
            <strong class="kpi-value">{{ tile.currentPct }}%</strong>
          </div>
          <div class="kpi-sub">
            {{ t.curve.effectPeakText(tile.peakPct, tile.peakTime, tile.overTime) }}
          </div>
          <div v-if="tile.doseSeverity" class="dose-dots-row">
            <span class="dose-dots-group" :title="`${tile.doseSeverity.tierLabel} · ${tile.doseSeverity.amountText}`">
              <span
                v-for="n in tile.doseSeverity.dots"
                :key="n"
                class="dose-dot shape-circle"
                :style="{ backgroundColor: tile.doseSeverity.color }"
              />
              <span
                v-if="tile.doseSeverity.overflowDots > 0"
                class="dose-dot-more"
                :style="{ color: tile.doseSeverity.color }"
              >+{{ tile.doseSeverity.overflowDots }}</span>
            </span>
            <span class="dose-dots-label" :style="{ color: tile.doseSeverity.color }">
              {{ tile.doseSeverity.tierLabel }}<template v-if="tile.doseSeverity.dangerMultiple"> {{ tile.doseSeverity.dangerMultiple }}</template>
            </span>
            <span class="dose-dots-amt">{{ tile.doseSeverity.amountText }}</span>
          </div>
        </div>
      </section>
    </template>

    <!-- Mobile Quick Recent Doses Strip -->
    <section v-if="isMobile && recentDoses.length" class="recent-section shape-rect">
      <div class="recent-header">
        <span class="recent-title">{{ t.curve.recentTitle }}</span>
        <span class="recent-count">{{ t.curve.recentCount(recentDoses.length) }}</span>
      </div>

      <div class="recent-list">
        <button
          v-for="d in recentDoses"
          :key="d.dose_id"
          type="button"
          class="recent-row shape-rect"
          @click="openDoseInspector(d.dose_id)"
        >
          <span class="recent-name">{{ resolveDisplayDrugName(d.drug_id, d.drugName, allDrugs, locale) }}</span>
          <span class="recent-meta">
            {{ formatDoseAmount(d.display_amount) }} {{ d.display_unit }} · {{ getLocalizedRouteLabel(d.route_of_administration, locale) }}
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

.dose-dots-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  flex-wrap: wrap;
}

.dose-dots-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.dose-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
}

.dose-dot-more {
  font-size: 10px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.dose-dots-label {
  font-size: var(--ui-font-xs);
  font-weight: 800;
}

.dose-dots-amt {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  margin-left: auto;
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
