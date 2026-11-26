<script setup lang="ts">
import { VlBottomDock, type BottomDockItem } from '@valance-ui/vue'
import { useWorkbench, type MobileTab } from '../../composables/useWorkbench'

const dockItems: BottomDockItem[] = [
  { id: 'curve', label: '曲线', icon: 'curve' },
  { id: 'records', label: '记录', icon: 'clock' },
  { id: 'calibration', label: '校准', icon: 'biotech' },
]

const { mobileTab, setMobileTab } = useWorkbench()
</script>

<template>
  <VlBottomDock
    :model-value="mobileTab"
    :items="dockItems"
    variant="capsule"
    aria-label="移动端主导航"
    @update:model-value="(id) => setMobileTab(id as MobileTab)"
  />
</template>
