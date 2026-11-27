<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorkbench } from '../../composables/useWorkbench'
import DoseHistoryPanel from './DoseHistoryPanel.vue'
import DrugLibraryPanel from './DrugLibraryPanel.vue'
import PlanListPanel from './PlanListPanel.vue'
import SubstanceColorsPanel from './SubstanceColorsPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import CreditsView from '../workspace/CreditsView.vue'
import HelpView from '../workspace/HelpView.vue'
import { useTvpI18n } from '../../i18n'

const { t } = useTvpI18n()
const { activitySection } = useWorkbench()
const sectionOrder = ['history', 'library', 'plans', 'colors', 'help', 'credits', 'settings']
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
  <aside class="left-sidebar shape-rect" :aria-label="t.nav.aria.leftSidebar">
    <Transition :name="transitionName" mode="out-in">
      <DoseHistoryPanel v-if="activitySection === 'history'" key="history" />
      <DrugLibraryPanel v-else-if="activitySection === 'library'" key="library" />
      <PlanListPanel v-else-if="activitySection === 'plans'" key="plans" />
      <SubstanceColorsPanel v-else-if="activitySection === 'colors'" key="colors" />
      <HelpView v-else-if="activitySection === 'help'" key="help" in-sidebar />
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
