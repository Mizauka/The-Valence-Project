<script setup lang="ts">
import { VlDockSheet, type BottomDockItem } from '@valance-ui/vue'
import { useWorkbench, type MobileTab } from '../../composables/useWorkbench'
import DoseFormView from '../workspace/DoseFormView.vue'

const dockItems: BottomDockItem[] = [
  { id: 'curve', label: '曲线', icon: 'curve' },
  { id: 'records', label: '记录', icon: 'clock' },
  { id: 'calibration', label: '校准', icon: 'biotech' },
]

const { mobileTab, mobileDockDetent, setMobileTab, setMobileDockDetent } = useWorkbench()
</script>

<template>
  <VlDockSheet
    :detent="mobileDockDetent"
    :nav-items="dockItems"
    :active-nav="mobileTab"
    :half-ratio="0.6"
    :full-ratio="0.92"
    title="记录用药"
    badge="DOSE"
    icon="plus"
    aria-label="记录用药与底部主导航"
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
