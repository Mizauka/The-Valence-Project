export type ModelType =
  | 'one_compartment'
  | 'two_compartment'
  | 'multi_compartment'
  | 'bi_exponential'
  | 'zero_order_patch'
  | 'widmark_bac'
  | 'tracked_only'
export type DrugSource = 'hrt' | 'journal' | 'custom'
export type CalibrationModelType = 'ratio' | 'ou-kalman'
export type MassConcentrationUnit = 'pg/mL' | 'ng/mL' | 'ng/dL' | 'µg/mL' | 'mg/L' | 'mg/dL'
export type ConcentrationUnit =
  | MassConcentrationUnit
  | 'g/L'
  | '% BAC'
  | 'pmol/L'
  | 'nmol/L'
  | 'µmol/L'

export type SublingualTier = 'quick' | 'casual' | 'standard' | 'strict'
export type GelSite = 'arm' | 'thigh' | 'scrotal'

export interface DoseExtras {
  sublingual_tier?: SublingualTier
  sublingual_hold_min?: number
  sublingual_theta?: number
  gel_site?: GelSite
  release_rate_ug_day?: number
  patch_wear_h?: number
}

export interface DurationPhase {
  onset_h?: number
  comeup_h?: number
  peak_h?: number
  offset_h?: number
  after_h?: number
  total_h?: number
}

export interface RouteInfo {
  route: string
  unit: string
}

export interface RawDrugRecord {
  drug_id: string
  name: string
  zh_name?: string
  aliases?: string[]
  tags?: string[]
  category?: string
  model_type?: string
  group_id?: string
  dose_unit?: string
  routes?: RouteInfo[]
  display_unit?: string
  molecular_weight?: number
  depot_model?: boolean
  allometric_weight?: boolean
  tracked_only?: boolean
  estimated_pk?: boolean
  parameters?: Record<string, number>
  route_params?: Record<string, Record<string, number>>
  duration_phases?: Record<string, DurationPhase>
}

export interface DrugRecord {
  drug_id: string
  name: string
  zh_name?: string
  aliases?: string[]
  tags?: string[]
  category?: string
  model_type: ModelType
  group_id: string
  dose_unit: string
  routes: RouteInfo[]
  display_unit: string
  molecular_weight: number
  depot_model: boolean
  allometric_weight?: boolean
  tracked_only?: boolean
  estimated_pk?: boolean
  parameters: Record<string, number>
  route_params?: Record<string, Record<string, number>>
  duration_phases?: Record<string, DurationPhase>
  source: DrugSource
}

export interface DoseRecord {
  dose_id: string
  drug_id: string
  /** Stored normalized to mg (except when drug uses custom non-mass unit without density) */
  dose_amount: number
  /** Unix epoch time in decimal hours */
  timestamp: number
  route: string
  /** Original input unit for exact round-trip display */
  input_unit?: string
  /** Optional route-specific modifiers (sublingual hold, gel site, patch rate/wear) */
  extras?: DoseExtras
}

export interface DoseInput {
  dose_id?: string
  drug_id: string
  dose_amount: number
  /** Unix epoch time in decimal hours */
  timestamp: number
  route?: string
  route_of_administration?: string
  input_unit?: string
  extras?: DoseExtras
}

export interface DisplayDose {
  dose_id: string
  drug_id: string
  dose_amount: number
  display_amount: number
  display_unit: string
  /** Unix epoch time in seconds */
  timestamp: number
  /** Unix epoch time in decimal hours */
  time_h: number
  route_of_administration: string
  drugName: string
  extras?: DoseExtras
}

export interface SimulationOutput {
  time_h: number[]
  concentrations: number[]
  drug_name: string
  zh_name?: string
  group_id: string
  display_unit: string
  molecular_weight: number
}

export interface CalibrationBand {
  calibrated: number[]
  ci95_low: number[]
  ci95_high: number[]
  ci68_low: number[]
  ci68_high: number[]
}

export interface LabResult {
  id: string
  /** Unix epoch time in decimal hours */
  time_h: number
  conc_value: number
  unit: string
  group_id: string
}

export interface DoseEvent {
  id: string
  route: string
  ester: string
  timeH: number
  doseMG: number
  extras?: DoseExtras & {
    drug_id?: string
    input_unit?: string
    /** Legacy / hrt.mahiro.uk camelCase extras accepted on import */
    sublingualTier?: number | SublingualTier
    sublingualTheta?: number
    gelSite?: number | GelSite
    releaseRateUGPerDay?: number
    patchWearH?: number
  }
}

export interface ExportPayload {
  meta: {
    version: number
    exportedAt: string
  }
  weight: number
  events: DoseEvent[]
  customDrugs?: RawDrugRecord[]
  calibration?: {
    model: CalibrationModelType
    labResults: LabResult[]
  }
  plans?: Plan[]
}

export interface PlanDose {
  drug_id: string
  drugName: string
  dose_amount: number
  dose_unit: string
  route: string
  /** Dosing interval in hours */
  interval_h: number
  /** Total duration in days */
  duration_d: number
}

export interface PlanReminder {
  enabled: boolean
  /** Local wall-clock time in "HH:mm" format, e.g. "09:00" */
  time: string
  /** Optional repeat interval in days (defaults to 1 = daily, or derived from plan doses) */
  intervalDays?: number
}

export interface Plan {
  id: string
  name: string
  description: string
  createdAt: string
  updatedAt: string
  doses: PlanDose[]
  reminder?: PlanReminder
}

export interface UserDataPayload {
  weight_kg: number
  calib_model: CalibrationModelType
  lab_results: LabResult[]
}
