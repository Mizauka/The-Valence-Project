<script setup lang="ts">
import { VlSheet } from '@valance-ui/vue'
import DoseFormView from '../workspace/DoseFormView.vue'
import DoseEditView from '../workspace/DoseEditView.vue'
import LabFormView from '../workspace/LabFormView.vue'
import DrugDetailView from '../workspace/DrugDetailView.vue'
import PlanEditorView from '../workspace/PlanEditorView.vue'
import CustomDrugView from '../workspace/CustomDrugView.vue'
import { useWorkbench } from '../../composables/useWorkbench'

const { mobileSheet, closeMobileSheet } = useWorkbench()
</script>

<template>
  <VlSheet
    :open="mobileSheet !== null"
    :title="mobileSheet?.title ?? ''"
    placement="bottom"
    max-height="88dvh"
    @update:open="(v) => !v && closeMobileSheet()"
  >
    <template v-if="mobileSheet">
      <DoseFormView v-if="mobileSheet.kind === 'add-dose'" in-sheet />
      <DoseEditView v-else-if="mobileSheet.kind === 'edit-dose'" in-sheet />
      <LabFormView v-else-if="mobileSheet.kind === 'edit-lab'" />
      <DrugDetailView
        v-else-if="mobileSheet.kind === 'drug-detail'"
        :drug-id="mobileSheet.drugId || ''"
      />
      <PlanEditorView v-else-if="mobileSheet.kind === 'plan-editor'" in-sheet />
      <CustomDrugView v-else in-sheet />
    </template>
  </VlSheet>
</template>
