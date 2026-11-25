<script setup lang="ts">
import { useWorkbench } from '../../composables/useWorkbench'
import DoseHistoryPanel from './DoseHistoryPanel.vue'
import DrugLibraryPanel from './DrugLibraryPanel.vue'
import PlanListPanel from './PlanListPanel.vue'
import SettingsPanel from './SettingsPanel.vue'

const { activitySection } = useWorkbench()
</script>

<template>
  <aside class="left-sidebar shape-rect" aria-label="左侧工作面板">
    <Transition name="panel-fade" mode="out-in">
      <DoseHistoryPanel v-if="activitySection === 'history'" key="history" />
      <DrugLibraryPanel v-else-if="activitySection === 'library'" key="library" />
      <PlanListPanel v-else-if="activitySection === 'plans'" key="plans" />
      <SettingsPanel v-else key="settings" />
    </Transition>
  </aside>
</template>

<style scoped>
.left-sidebar {
  height: 100%;
  width: 100%;
  background-color: var(--bg-surface);
  overflow: hidden;
  min-width: 0;
}
</style>
