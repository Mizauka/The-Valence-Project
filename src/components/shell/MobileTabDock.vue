<script setup lang="ts">
import { computed } from 'vue'
import { VlDockSheet, type BottomDockItem } from '@valance-ui/vue'
import { useWorkbench, type MobileTab } from '../../composables/useWorkbench'
import { useTvpI18n } from '../../i18n'
import DoseFormView from '../workspace/DoseFormView.vue'

const { t, locale } = useTvpI18n()

const dockItems = computed<BottomDockItem[]>(() => [
  { id: 'curve', label: t.value.nav.mobileDock.curve, icon: 'curve' },
  { id: 'records', label: t.value.nav.mobileDock.records, icon: 'clock' },
  { id: 'calibration', label: t.value.nav.mobileDock.calibration, icon: 'biotech' },
  { id: 'help', label: locale.value === 'en' ? 'Help' : '帮助', icon: 'help-circle' },
])

const { mobileTab, mobileDockDetent, setMobileTab, setMobileDockDetent } = useWorkbench()
</script>

<template>
  <VlDockSheet
    :detent="mobileDockDetent"
    :nav-items="dockItems"
    :active-nav="mobileTab"
    :half-ratio="0.6"
    :full-ratio="0.92"
    :title="t.doseForm.dockSheetTitle"
    badge="DOSE"
    icon="plus"
    :aria-label="t.nav.aria.mobileDock"
    @update:detent="setMobileDockDetent"
    @update:active-nav="(id) => setMobileTab(id as MobileTab)"
  >
    <div class="dock-dose-form-wrap">
      <DoseFormView in-sheet />
    </div>
  </VlDockSheet>
</template>

<style scoped>
.dock-dose-form-wrap {
  padding: 12px 12px 18px 12px;
}
</style>
