// ─── useCalibrationForm ───────────────────────────────────────────
// Form state for adding or editing a lab result using local datetime.

import { ref, computed } from 'vue'
import { useCalibration } from './useCalibration'
import { useSimulation } from './useSimulation'
import { useDrugLibrary } from './useDrugLibrary'
import { useAppPreferences } from './useAppPreferences'
import { fromLocalDateTimeInputToHours, toLocalDateTimeInput } from './useDateTime'
import { generateUUID, type LabResult } from '../engine'
import { getDrugPrimaryName, useTvpI18n } from '../i18n'

export const LAB_UNITS = ['pg/mL', 'pmol/L', 'ng/mL', 'ng/dL', 'nmol/L', 'µg/mL', 'mg/L', 'mg/dL'] as const

export interface LabGroupOption {
  id: string
  label: string
  sub: string
  defaultUnit: string
}

const DEFAULT_GROUP_META: Record<string, { zh: string; en: string; unit: string }> = {
  E2: { zh: '雌二醇 (E2)', en: 'Estradiol (E2)', unit: 'pg/mL' },
  T: { zh: '睾酮 (T)', en: 'Testosterone (T)', unit: 'ng/dL' },
  CPA: { zh: '醋酸环丙孕酮 (CPA)', en: 'Cyproterone Acetate (CPA)', unit: 'ng/mL' },
  BICA: { zh: '比卡鲁胺 (BICA)', en: 'Bicalutamide (BICA)', unit: 'ng/mL' },
  P4: { zh: '黄体酮 (P4)', en: 'Progesterone (P4)', unit: 'ng/mL' },
}

export function useCalibrationForm() {
  const { addLab, labResults } = useCalibration()
  const sim = useSimulation()
  const { allDrugs } = useDrugLibrary()
  const { showJournalDrugs } = useAppPreferences()
  const { locale } = useTvpI18n()

  const editingId = ref<string | null>(null)
  const dateTime = ref(toLocalDateTimeInput())
  const concValue = ref('')
  const unit = ref<string>('pg/mL')
  const groupId = ref('')

  const groupOptions = computed<LabGroupOption[]>(() => {
    const map = new Map<string, LabGroupOption>()
    const isEn = locale.value === 'en'

    for (const [id, meta] of Object.entries(DEFAULT_GROUP_META)) {
      map.set(id, {
        id,
        label: isEn ? meta.en : meta.zh,
        sub: id,
        defaultUnit: meta.unit,
      })
    }

    for (const r of sim.rawResults.value) {
      const id = r.group_id || r.drug_name
      if (!id || map.has(id)) continue
      map.set(id, {
        id,
        label: isEn ? r.drug_name : (r.zh_name || r.drug_name),
        sub: id,
        defaultUnit: r.display_unit || 'ng/mL',
      })
    }

    for (const d of allDrugs.value) {
      if (!showJournalDrugs.value && d.source === 'journal') continue
      const id = d.group_id || d.name
      if (!id || map.has(id)) continue
      map.set(id, {
        id,
        label: getDrugPrimaryName(d, locale.value),
        sub: d.group_id || d.name,
        defaultUnit: d.display_unit || 'ng/mL',
      })
    }

    for (const lab of labResults.value) {
      if (lab.group_id && !map.has(lab.group_id)) {
        map.set(lab.group_id, {
          id: lab.group_id,
          label: lab.group_id,
          sub: lab.group_id,
          defaultUnit: lab.unit || 'pg/mL',
        })
      }
    }

    return Array.from(map.values())
  })

  const availableGroups = computed(() => groupOptions.value.map(g => g.id))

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
    groupOptions,
    availableGroups,
    canSave,
    reset,
    loadForEdit,
    save,
  }
}
