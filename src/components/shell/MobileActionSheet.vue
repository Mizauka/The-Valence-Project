<script setup lang="ts">
import { ref, watch } from 'vue'
import { VlSheet } from '@valance-ui/vue'
import DoseFormView from '../workspace/DoseFormView.vue'
import DoseEditView from '../workspace/DoseEditView.vue'
import LabFormView from '../workspace/LabFormView.vue'
import DrugDetailView from '../workspace/DrugDetailView.vue'
import PlanEditorView from '../workspace/PlanEditorView.vue'
import CustomDrugView from '../workspace/CustomDrugView.vue'
import { useWorkbench, type MobileSheetState } from '../../composables/useWorkbench'

const { mobileSheet, closeMobileSheet } = useWorkbench()
const renderedSheet = ref<MobileSheetState | null>(mobileSheet.value)

watch(
  mobileSheet,
  (next) => {
    if (next !== null) {
      renderedSheet.value = next
    }
  },
  { immediate: true },
)

function onSheetClosed() {
  if (mobileSheet.value === null) {
    renderedSheet.value = null
  }
}
</script>

<template>
  <VlSheet
    :open="mobileSheet !== null"
    :title="renderedSheet?.title ?? ''"
    placement="bottom"
    max-height="88dvh"
    @update:open="(v) => !v && closeMobileSheet()"
    @closed="onSheetClosed"
  >
    <template v-if="renderedSheet">
      <DoseFormView v-if="renderedSheet.kind === 'add-dose'" in-sheet />
      <DoseEditView v-else-if="renderedSheet.kind === 'edit-dose'" in-sheet />
      <LabFormView v-else-if="renderedSheet.kind === 'edit-lab'" />
      <DrugDetailView
        v-else-if="renderedSheet.kind === 'drug-detail'"
        :drug-id="renderedSheet.drugId || ''"
      />
      <PlanEditorView v-else-if="renderedSheet.kind === 'plan-editor'" in-sheet />
      <CustomDrugView v-else in-sheet />
    </template>
  </VlSheet>
</template>
