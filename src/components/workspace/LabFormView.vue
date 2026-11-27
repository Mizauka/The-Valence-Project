<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { VlButton, VlDateTimePicker, VlDialog, VlInput, VlScrollArea, VlSelect } from '@valance-ui/vue'
import { useCalibrationForm, LAB_UNITS, type LabGroupOption } from '../../composables/useCalibrationForm'
import { useCalibration } from '../../composables/useCalibration'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'
import { useTvpI18n } from '../../i18n'

const calForm = useCalibrationForm()
const { removeLabById } = useCalibration()
const { editingLab, closeMobileSheet } = useWorkbench()
const toast = useToast()
const { t, locale } = useTvpI18n()

const isEn = computed(() => locale.value === 'en')
const confirmDelete = ref(false)
const groupDialogOpen = ref(false)
const groupSearch = ref('')

const filteredGroupOptions = computed(() => {
  const q = groupSearch.value.trim().toLowerCase()
  const list = calForm.groupOptions.value
  if (!q) return list.slice(0, 60)
  return list
    .filter(g => g.id.toLowerCase().includes(q) || g.label.toLowerCase().includes(q) || g.sub.toLowerCase().includes(q))
    .slice(0, 80)
})

const selectedGroupDisplay = computed(() => {
  const cur = calForm.groupId.value.trim()
  if (!cur) return t.value.rightPanel.allGroups
  const found = calForm.groupOptions.value.find(g => g.id.toLowerCase() === cur.toLowerCase())
  return found ? found.label : cur
})

function pickGroup(opt: LabGroupOption | null) {
  if (!opt) {
    calForm.groupId.value = ''
  } else {
    calForm.groupId.value = opt.id
    if (LAB_UNITS.includes(opt.defaultUnit as (typeof LAB_UNITS)[number])) {
      calForm.unit.value = opt.defaultUnit
    }
  }
  groupDialogOpen.value = false
}

watch(
  editingLab,
  (lab) => {
    confirmDelete.value = false
    if (lab) {
      calForm.loadForEdit(lab)
    } else {
      calForm.reset()
    }
  },
  { immediate: true },
)

async function handleSave() {
  const isEdit = Boolean(calForm.editingId.value)
  const ok = await calForm.save()
  if (ok) {
    toast.success(isEdit ? t.value.rightPanel.toasts.labUpdated : t.value.rightPanel.toasts.labAdded)
    editingLab.value = null
    closeMobileSheet()
  }
}

async function handleDelete() {
  if (!calForm.editingId.value) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  await removeLabById(calForm.editingId.value)
  editingLab.value = null
  toast.success(t.value.rightPanel.toasts.labDeleted)
  closeMobileSheet()
}
</script>

<template>
  <div class="lab-sheet-form">
    <div class="flat-field">
      <label class="flat-label">{{ t.rightPanel.labTimeLabel }}</label>
      <VlDateTimePicker v-model="calForm.dateTime.value" />
    </div>

    <div class="grid-2">
      <VlInput
        :model-value="calForm.concValue.value"
        type="number"
        step="any"
        min="0"
        :label="t.rightPanel.concLabel"
        :placeholder="t.rightPanel.concPlaceholder"
        @update:model-value="(val) => (calForm.concValue.value = val)"
      />

      <div class="flat-field">
        <label class="flat-label">{{ t.rightPanel.unitLabel }}</label>
        <VlSelect
          :model-value="calForm.unit.value"
          :options="LAB_UNITS.map((u) => ({ value: u, label: u }))"
          @update:model-value="(val) => (calForm.unit.value = String(val))"
        />
      </div>
    </div>

    <!-- Mobile Substance Group Dialog Picker -->
    <div class="flat-field">
      <label class="flat-label">{{ t.rightPanel.groupLabel }}</label>
      <VlButton
        variant="outline"
        shape="rect"
        block
        icon-right="chevron-right"
        class="group-btn"
        @click="groupDialogOpen = true"
      >
        {{ selectedGroupDisplay }}
      </VlButton>
    </div>

    <div class="form-actions">
      <VlButton
        v-if="calForm.editingId.value"
        variant="danger"
        icon="trash"
        style="flex: 1"
        @click="handleDelete"
      >
        {{ confirmDelete ? t.rightPanel.confirmDeleteBtn : t.rightPanel.deleteBtn }}
      </VlButton>

      <VlButton
        variant="primary"
        icon="check"
        style="flex: 1.6"
        :disabled="!calForm.canSave.value"
        @click="handleSave"
      >
        {{ calForm.editingId.value ? t.rightPanel.updateLabBtn : t.rightPanel.saveLabBtn }}
      </VlButton>
    </div>

    <VlDialog
      :open="groupDialogOpen"
      :title="isEn ? 'Select Substance Group' : '选择物质分组'"
      width="min(440px, 94vw)"
      @update:open="(v) => (groupDialogOpen = v)"
    >
      <div class="dlg-body">
        <VlInput
          v-model="groupSearch"
          shape="pill"
          prefix-icon="search"
          clearable
          :placeholder="isEn ? 'Search group...' : '搜索物质分组...'"
        />

        <VlScrollArea class="dlg-scroll">
          <div class="dlg-list">
            <button
              type="button"
              class="dlg-row shape-rect"
              :class="{ active: !calForm.groupId.value }"
              @click="pickGroup(null)"
            >
              <span class="dlg-bar shape-rect" />
              <span class="dlg-name">{{ t.rightPanel.allGroups }}</span>
            </button>

            <button
              v-for="opt in filteredGroupOptions"
              :key="opt.id"
              type="button"
              class="dlg-row shape-rect"
              :class="{ active: calForm.groupId.value.toLowerCase() === opt.id.toLowerCase() }"
              @click="pickGroup(opt)"
            >
              <span class="dlg-bar shape-rect" />
              <span class="dlg-name">{{ opt.label }}</span>
              <span class="dlg-sub">{{ opt.sub }}</span>
            </button>
          </div>
        </VlScrollArea>
      </div>
    </VlDialog>
  </div>
</template>

<style scoped>
.lab-sheet-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.group-btn {
  justify-content: space-between;
}

.form-actions {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}

.dlg-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dlg-scroll {
  height: min(50dvh, 340px);
  border: 1px solid var(--divider-hairline);
  background-color: var(--bg-base);
}

.dlg-list {
  display: flex;
  flex-direction: column;
}

.dlg-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--divider-hairline);
  text-align: left;
}

.dlg-row.active {
  background-color: var(--accent-primary-soft);
}

.dlg-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: transparent;
}

.dlg-row.active .dlg-bar {
  background-color: var(--accent-primary);
}

.dlg-name {
  font-size: var(--ui-font-md);
  font-weight: 700;
  color: var(--text-primary);
}

.dlg-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
}
</style>
