// ─── useCalibrationForm ───────────────────────────────────────────
// Form state for adding or editing a lab result using local datetime.

import { ref, computed } from 'vue'
import { useCalibration } from './useCalibration'
import { useSimulation } from './useSimulation'
import { fromLocalDateTimeInputToHours, toLocalDateTimeInput } from './useDateTime'
import { generateUUID, type LabResult } from '../engine'

export const LAB_UNITS = ['pg/mL', 'pmol/L', 'ng/mL', 'ng/dL', 'nmol/L', 'µg/mL', 'mg/L', 'mg/dL'] as const

export function useCalibrationForm() {
  const { addLab, labResults } = useCalibration()
  const sim = useSimulation()

  const editingId = ref<string | null>(null)
  const dateTime = ref(toLocalDateTimeInput())
  const concValue = ref('')
  const unit = ref<string>('pg/mL')
  const groupId = ref('')

  const availableGroups = computed(() => {
    const groups = new Set<string>(['E2', 'CPA', 'T', 'BICA', 'P4'])
    for (const r of sim.rawResults.value) {
      if (r.drug_name) groups.add(r.drug_name)
    }
    for (const lab of labResults.value) {
      if (lab.group_id) groups.add(lab.group_id)
    }
    return Array.from(groups)
  })

  const canSave = computed(() => {
    const t = fromLocalDateTimeInputToHours(dateTime.value)
    const c = parseFloat(concValue.value)
    return Number.isFinite(t) && Number.isFinite(c) && c > 0
  })

  function reset(defaultGroup = ''): void {
    editingId.value = null
    dateTime.value = toLocalDateTimeInput()
    concValue.value = ''
    unit.value =
      defaultGroup === 'T'
        ? 'ng/dL'
        : defaultGroup === 'CPA' || defaultGroup === 'BICA' || defaultGroup === 'P4'
          ? 'ng/mL'
          : 'pg/mL'
    groupId.value = defaultGroup
  }

  function loadForEdit(lab: LabResult): void {
    editingId.value = lab.id
    dateTime.value = toLocalDateTimeInput(lab.time_h * 3_600_000)
    concValue.value = String(lab.conc_value)
    unit.value = lab.unit || 'pg/mL'
    groupId.value = lab.group_id || ''
  }

  async function save(): Promise<boolean> {
    if (!canSave.value) return false
    const timeH = fromLocalDateTimeInputToHours(dateTime.value)
    const lab: LabResult = {
      id: editingId.value || generateUUID(),
      time_h: timeH,
      conc_value: parseFloat(concValue.value),
      unit: unit.value,
      group_id: groupId.value.trim(),
    }
    await addLab(lab)
    reset()
    return true
  }

  return {
    editingId,
    dateTime,
    concValue,
    unit,
    groupId,
    availableGroups,
    canSave,
    reset,
    loadForEdit,
    save,
  }
}
