<script setup lang="ts">
import { computed } from 'vue'
import { VlSegmentedControl, type SegmentOption } from '@valance-ui/vue'
import type { DoseExtras, DrugRecord, GelSite, SublingualTier } from '../../engine'
import { useTvpI18n } from '../../i18n'

const props = defineProps<{
  drug: DrugRecord | null
  route: string
  unit: string
  modelValue: DoseExtras
}>()

const emit = defineEmits<{
  'update:modelValue': [value: DoseExtras]
}>()

const { t } = useTvpI18n()

const routeLow = computed(() => (props.route || '').toLowerCase())

const isDualSublingual = computed(() =>
  routeLow.value === 'sublingual' && props.drug?.route_params?.sublingual?.sublingual_dual === 1,
)

const isSiteGel = computed(() =>
  routeLow.value === 'gel' && props.drug?.route_params?.gel?.gel_arm !== undefined,
)

const isPatchApplyOrPellet = computed(() =>
  routeLow.value === 'patchapply' || routeLow.value === 'pellet',
)

const isPatchRemove = computed(() => routeLow.value === 'patchremove')
const isTrackedOnly = computed(() => Boolean(props.drug?.tracked_only || props.drug?.model_type === 'tracked_only'))

const tierOptions = computed<SegmentOption<SublingualTier>[]>(() => [
  { value: 'quick', label: t.value.routeExtras.tiers.quick },
  { value: 'casual', label: t.value.routeExtras.tiers.casual },
  { value: 'standard', label: t.value.routeExtras.tiers.standard },
  { value: 'strict', label: t.value.routeExtras.tiers.strict },
])

const gelSiteOptions = computed<SegmentOption<GelSite>[]>(() => [
  { value: 'arm', label: t.value.routeExtras.gelSites.arm },
  { value: 'thigh', label: t.value.routeExtras.gelSites.thigh },
  { value: 'scrotal', label: t.value.routeExtras.gelSites.scrotal },
])

const defaultWearPlaceholder = computed(() => {
  const rp = props.drug?.route_params?.[routeLow.value]
  if (rp?.default_wear_h) return String(rp.default_wear_h)
  return routeLow.value === 'pellet' ? '2160' : '84'
})

function updateField<K extends keyof DoseExtras>(key: K, value: DoseExtras[K]) {
  const next: DoseExtras = { ...props.modelValue }
  if (value === undefined || value === null || (typeof value === 'number' && !Number.isFinite(value))) {
    delete next[key]
  } else {
    next[key] = value
  }
  emit('update:modelValue', next)
}

function handleHoldInput(raw: string) {
  const n = parseFloat(raw)
  updateField('sublingual_hold_min', Number.isFinite(n) && n > 0 ? n : undefined)
}

function handleRateInput(raw: string) {
  const n = parseFloat(raw)
  updateField('release_rate_ug_day', Number.isFinite(n) && n > 0 ? n : undefined)
}

function handleWearInput(raw: string) {
  const n = parseFloat(raw)
  updateField('patch_wear_h', Number.isFinite(n) && n > 0 ? n : undefined)
}
</script>

<template>
  <div
    v-if="isDualSublingual || isSiteGel || isPatchApplyOrPellet || isPatchRemove || isTrackedOnly"
    class="extras-box shape-rect"
  >
    <div v-if="isTrackedOnly" class="extras-note shape-rect">
      {{ t.routeExtras.trackedOnlyNote }}
    </div>

    <div v-if="isPatchRemove" class="extras-note shape-rect">
      {{ t.routeExtras.patchRemoveNote }}
    </div>

    <template v-if="isDualSublingual">
      <div class="flat-field">
        <label class="flat-label">{{ t.routeExtras.slTierLabel }}</label>
        <VlSegmentedControl
          :model-value="modelValue.sublingual_tier || 'standard'"
          :options="tierOptions"
          size="md"
          surface="activity"
          full-width
          @update:model-value="(val) => updateField('sublingual_tier', val as SublingualTier)"
        />
      </div>

      <div class="flat-field">
        <label class="flat-label">{{ t.routeExtras.slCustomLabel }}</label>
        <div class="flat-input-box">
          <input
            type="number"
            min="1"
            max="60"
            step="1"
            :placeholder="t.routeExtras.slCustomPlaceholder"
            class="flat-input"
            :value="modelValue.sublingual_hold_min ?? ''"
            @input="handleHoldInput(($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
    </template>

    <div v-if="isSiteGel" class="flat-field">
      <label class="flat-label">{{ t.routeExtras.gelSiteLabel }}</label>
      <VlSegmentedControl
        :model-value="modelValue.gel_site || 'arm'"
        :options="gelSiteOptions"
        size="md"
        surface="activity"
        full-width
        @update:model-value="(val) => updateField('gel_site', val as GelSite)"
      />
    </div>

    <div v-if="isPatchApplyOrPellet" class="grid-2">
      <div class="flat-field">
        <label class="flat-label">{{ t.routeExtras.releaseRateLabel }}</label>
        <div class="flat-input-box">
          <input
            type="number"
            min="0"
            step="any"
            :placeholder="unit.includes('/d') ? t.routeExtras.releaseRateSpecified : t.routeExtras.releaseRateExample"
            class="flat-input"
            :value="modelValue.release_rate_ug_day ?? ''"
            @input="handleRateInput(($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <div class="flat-field">
        <label class="flat-label">{{ t.routeExtras.wearDurationLabel }}</label>
        <div class="flat-input-box">
          <input
            type="number"
            min="0.5"
            step="any"
            :placeholder="t.routeExtras.wearDefaultPlaceholder(String(defaultWearPlaceholder))"
            class="flat-input"
            :value="modelValue.patch_wear_h ?? ''"
            @input="handleWearInput(($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.extras-box {
  padding: 10px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-secondary);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.extras-note {
  font-size: var(--ui-font-xs);
  line-height: 1.5;
  color: var(--text-secondary);
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
