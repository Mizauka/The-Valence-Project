<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorkbench } from '../../composables/useWorkbench'
import DoseHistoryPanel from './DoseHistoryPanel.vue'
import DrugLibraryPanel from './DrugLibraryPanel.vue'
import PlanListPanel from './PlanListPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import CreditsView from '../workspace/CreditsView.vue'

const { activitySection } = useWorkbench()
const sectionOrder = ['history', 'library', 'plans', 'credits', 'settings']
const dir = ref<'next' | 'prev'>('next')

watch(activitySection, (next, prev) => {
  const fromIdx = sectionOrder.indexOf(prev)
  const toIdx = sectionOrder.indexOf(next)
  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
    dir.value = toIdx > fromIdx ? 'next' : 'prev'
  }
})

const transitionName = computed(() =>
  dir.value === 'next' ? 'vl-slide-fade-v-next' : 'vl-slide-fade-v-prev',
)
</script>

<template>
  <aside class="left-sidebar shape-rect" aria-label="左侧工作面板">
    <Transition :name="transitionName" mode="out-in">
      <DoseHistoryPanel v-if="activitySection === 'history'" key="history" />
      <DrugLibraryPanel v-else-if="activitySection === 'library'" key="library" />
      <PlanListPanel v-else-if="activitySection === 'plans'" key="plans" />
      <CreditsView v-else-if="activitySection === 'credits'" key="credits" in-sidebar />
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
