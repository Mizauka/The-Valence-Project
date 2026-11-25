<script setup lang="ts">
import { ref, watch } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import { useCalibrationForm, LAB_UNITS } from '../../composables/useCalibrationForm'
import { useCalibration } from '../../composables/useCalibration'
import { useWorkbench } from '../../composables/useWorkbench'
import { useToast } from '../../composables/useToast'

const calForm = useCalibrationForm()
const { removeLabById } = useCalibration()
const { editingLab, closeMobileSheet } = useWorkbench()
const toast = useToast()

const confirmDelete = ref(false)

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
    toast.success(isEdit ? '已更新血检校准记录' : '已添加血检校准记录')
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
  toast.success('已删除血检记录')
  closeMobileSheet()
}
</script>

<template>
  <div class="lab-sheet-form">
    <div class="flat-field">
      <label class="flat-label">采血时间（本地）</label>
      <div class="flat-input-box">
        <input
          type="datetime-local"
          class="flat-input"
          :value="calForm.dateTime.value"
          @input="calForm.dateTime.value = ($event.target as HTMLInputElement).value"
        />
      </div>
    </div>

    <div class="grid-2">
      <div class="flat-field">
        <label class="flat-label">实测浓度</label>
        <div class="flat-input-box">
          <input
            type="number"
            step="any"
            min="0"
            placeholder="如 180"
            class="flat-input"
            :value="calForm.concValue.value"
            @input="calForm.concValue.value = ($event.target as HTMLInputElement).value"
          />
        </div>
      </div>

      <div class="flat-field">
        <label class="flat-label">单位</label>
        <div class="flat-input-box">
          <select
            class="flat-select"
            :value="calForm.unit.value"
            @change="calForm.unit.value = ($event.target as HTMLSelectElement).value"
          >
            <option v-for="u in LAB_UNITS" :key="u" :value="u">{{ u }}</option>
          </select>
        </div>
      </div>
    </div>

    <div class="flat-field">
      <label class="flat-label">目标分组（如 E2 / CPA）</label>
      <div class="flat-input-box">
        <input
          list="valence-sheet-lab-groups"
          placeholder="留空则应用于全部"
          class="flat-input"
          :value="calForm.groupId.value"
          @input="calForm.groupId.value = ($event.target as HTMLInputElement).value"
        />
      </div>
      <datalist id="valence-sheet-lab-groups">
        <option v-for="g in calForm.availableGroups.value" :key="g" :value="g" />
      </datalist>
      <div class="flat-hint">支持按对应物质的分子量自动换算 pmol/L、nmol/L 等摩尔浓度。</div>
    </div>

    <div class="form-actions">
      <button
        v-if="calForm.editingId.value"
        type="button"
        class="flat-btn danger"
        style="flex: 1"
        @click="handleDelete"
      >
        <IconGlyph name="trash" :size="14" />
        <span>{{ confirmDelete ? '确认删除' : '删除' }}</span>
      </button>

      <button
        type="button"
        class="flat-btn primary"
        style="flex: 1.6"
        :disabled="!calForm.canSave.value"
        @click="handleSave"
      >
        <IconGlyph name="check" :size="14" />
        <span>{{ calForm.editingId.value ? '更新血检值' : '保存血检值' }}</span>
      </button>
    </div>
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

.form-actions {
  display: flex;
  gap: 8px;
  padding-top: 6px;
}
</style>
