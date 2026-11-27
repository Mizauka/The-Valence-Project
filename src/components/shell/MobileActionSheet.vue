<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { VlSheet } from '@valance-ui/vue'
import DoseFormView from '../workspace/DoseFormView.vue'
import DoseEditView from '../workspace/DoseEditView.vue'
import LabFormView from '../workspace/LabFormView.vue'
import DrugDetailView from '../workspace/DrugDetailView.vue'
import PlanEditorView from '../workspace/PlanEditorView.vue'
import CustomDrugView from '../workspace/CustomDrugView.vue'
import CreditsView from '../workspace/CreditsView.vue'
import { useWorkbench, type MobileSheetState } from '../../composables/useWorkbench'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { resolveDisplayDrugName, useTvpI18n } from '../../i18n'

const { t, locale } = useTvpI18n()
const { allDrugs } = useDrugLibrary()
const { mobileSheet, editingLab, editingCustomDrug, closeMobileSheet } = useWorkbench()
const renderedSheet = ref<MobileSheetState | null>(mobileSheet.value)
const sheetDetent = ref<'half' | 'full'>('half')

const resolvedSheetTitle = computed(() => {
  const sheet = renderedSheet.value
  if (!sheet) return ''
  switch (sheet.kind) {
    case 'add-dose': return t.value.tabs.addDose
    case 'edit-dose': return t.value.tabs.editDose
    case 'edit-lab': return editingLab.value ? t.value.tabs.editLab : t.value.tabs.addLab
    case 'drug-detail':
      return resolveDisplayDrugName(sheet.drugId || '', sheet.title, allDrugs.value, locale.value)
    case 'credits': return t.value.tabs.creditsMobileTitle
    case 'custom-drug':
      return editingCustomDrug.value
        ? t.value.tabs.customDrugEdit(editingCustomDrug.value.name)
        : t.value.tabs.customDrugNew
    case 'plan-editor': return sheet.title
  }
})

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
    :title="resolvedSheetTitle"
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
