<script setup lang="ts">
import { ref, watch } from 'vue'
import { VlSheet } from '@valance-ui/vue'
import DoseFormView from '../workspace/DoseFormView.vue'
import DoseEditView from '../workspace/DoseEditView.vue'
import LabFormView from '../workspace/LabFormView.vue'
import DrugDetailView from '../workspace/DrugDetailView.vue'
import PlanEditorView from '../workspace/PlanEditorView.vue'
import CustomDrugView from '../workspace/CustomDrugView.vue'
import CreditsView from '../workspace/CreditsView.vue'
import { useWorkbench, type MobileSheetState } from '../../composables/useWorkbench'

const { mobileSheet, closeMobileSheet } = useWorkbench()
const renderedSheet = ref<MobileSheetState | null>(mobileSheet.value)
const sheetDetent = ref<'half' | 'full'>('half')

watch(
  mobileSheet,
  (next, prev) => {
    if (next !== null) {
      renderedSheet.value = next
      if (!prev) {
        sheetDetent.value = 'half'
      }
    }
  },
  { immediate: true },
)

function onSheetClosed() {
  if (mobileSheet.value === null) {
    renderedSheet.value = null
    sheetDetent.value = 'half'
  }
}
</script>

<template>
  <VlSheet
    v-model:detent="sheetDetent"
    :open="mobileSheet !== null"
    :title="renderedSheet?.title ?? ''"
    placement="bottom"
    expandable
    :half-ratio="0.56"
    :full-ratio="0.9"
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
      <CreditsView v-else-if="renderedSheet.kind === 'credits'" in-sheet />
      <CustomDrugView v-else in-sheet />
    </template>
  </VlSheet>
</template>
