<script setup lang="ts">
import { VlScrollArea } from '@valance-ui/vue'
import { useWorkbench } from '../../composables/useWorkbench'
import CurveWorkspace from './CurveWorkspace.vue'
import DoseFormView from './DoseFormView.vue'
import DrugDetailView from './DrugDetailView.vue'
import PlanEditorView from './PlanEditorView.vue'
import CustomDrugView from './CustomDrugView.vue'
import CreditsView from './CreditsView.vue'
import HelpView from './HelpView.vue'

const { activeTab, isMobile } = useWorkbench()
</script>

<template>
  <VlScrollArea class="center-scroll">
    <div class="center-content" :class="{ mobile: isMobile }">
      <Transition name="panel-fade" mode="out-in">
        <CurveWorkspace v-if="activeTab.kind === 'curve'" key="curve" />
        <DoseFormView v-else-if="activeTab.kind === 'add-dose'" key="add-dose" />
        <DrugDetailView
          v-else-if="activeTab.kind === 'drug-detail'"
          :key="activeTab.id"
          :drug-id="activeTab.drugId || ''"
        />
        <PlanEditorView v-else-if="activeTab.kind === 'plan-editor'" key="plan-editor" />
        <CreditsView v-else-if="activeTab.kind === 'credits'" key="credits" />
        <HelpView v-else-if="activeTab.kind === 'help'" key="help" />
        <CustomDrugView v-else key="custom-drug" />
      </Transition>
    </div>
  </VlScrollArea>
</template>

<style scoped>
.center-scroll {
  flex: 1;
  min-height: 0;
  background-color: var(--bg-base);
}

.center-content {
  padding: 16px 20px 32px 20px;
  max-width: 1120px;
  margin: 0 auto;
}

.center-content.mobile {
  padding: 12px 12px 92px 12px;
}
</style>
