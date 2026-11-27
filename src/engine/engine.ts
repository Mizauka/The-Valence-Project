import type {
  CalibrationBand,
  CalibrationModelType,
  DoseExtras,
  DoseRecord,
  DrugRecord,
  DrugSource,
  LabResult,
  ModelType,
  RawDrugRecord,
  SimulationOutput,
  UserDataPayload,
} from './types'
import { createOneCompartment, oneCompartmentAmount } from './pk/oneComp'
import { createTwoCompartment, twoCompartmentAmount } from './pk/twoComp'
import {
  depotInjectionAmount,
  depotOralAmount,
  gelSiteBioavailability,
  pairPatchRemovals,
  patchOrPelletAmount,
  sublingualDualAmount,
} from './pk/depot'
import { allometricClearanceFactor, stable2StepAmount } from './pk/math'
import { biExponentialAmount, ivBolusAmount, simulateWidmarkAlcohol } from './pk/special'
import { isEffectJournalDrug } from './pd/effectCurve'
import { generateCalibrationBand } from './calibration'
import { mgPerMlToUnitFactor } from './units'
import { generateUUID } from './uuid'

interface DoseWithDrug {
  dose: DoseRecord
  drug: DrugRecord
}

const VALID_MODELS = new Set<ModelType>([
  'one_compartment',
  'two_compartment',
  'multi_compartment',
  'bi_exponential',
  'zero_order_patch',
  'widmark_bac',
  'tracked_only',
])

const HRT_SHORT_CODE_ALIASES: Record<string, string> = {
  E2: 'hrt_e2',
  EB: 'hrt_eb',
  EV: 'hrt_ev',
  EC: 'hrt_ec',
  EN: 'hrt_en',
  EU: 'hrt_eu',
  CPA: 'hrt_cpa',
  BICA: 'hrt_bica',
  T: 'hrt_t',
  TC: 'hrt_tc',
  TE: 'hrt_te',
  TU: 'hrt_tu',
  P4: 'hrt_p4',
  SPIRO: 'hrt_spiro',
  MPA: 'hrt_mpa',
  LEUP: 'hrt_leup',
  TRIP: 'hrt_trip',
  RLX: 'hrt_rlx',
}

function inferSource(drugId: string): DrugSource {
  if (drugId.startsWith('hrt_')) return 'hrt'
  if (drugId.startsWith('journal_')) return 'journal'
  return 'custom'
}

export function normalizeDrugRecord(raw: RawDrugRecord): DrugRecord {
  const doseUnit = raw.dose_unit || 'mg'
  const routes = (raw.routes && raw.routes.length > 0
    ? raw.routes
    : [{ route: 'oral', unit: doseUnit }]
  ).map(r => ({
    route: r.route || 'oral',
    unit: r.unit || doseUnit,
  }))

  const rawModel = raw.model_type as ModelType | undefined
  const modelType: ModelType = rawModel && VALID_MODELS.has(rawModel)
    ? rawModel
    : 'one_compartment'

  return {
    drug_id: raw.drug_id || '',
    name: raw.name || '',
    ...(raw.zh_name ? { zh_name: raw.zh_name } : {}),
    ...(raw.aliases?.length ? { aliases: [...raw.aliases] } : {}),
    ...(raw.tags?.length ? { tags: [...raw.tags] } : {}),
    ...(raw.category ? { category: raw.category } : {}),
    model_type: modelType,
    group_id: raw.group_id || '',
    dose_unit: doseUnit,
    routes,
    display_unit: raw.display_unit || '',
    molecular_weight: raw.molecular_weight ?? 0,
    depot_model: Boolean(raw.depot_model),
    ...(raw.allometric_weight ? { allometric_weight: true } : {}),
    ...(raw.tracked_only || modelType === 'tracked_only' ? { tracked_only: true } : {}),
    ...(raw.estimated_pk ? { estimated_pk: true } : {}),
    parameters: { ...(raw.parameters ?? {}) },
    route_params: raw.route_params
      ? Object.fromEntries(
          Object.entries(raw.route_params).map(([k, v]) => [k.toLowerCase(), { ...v }]),
        )
      : undefined,
    ...(raw.duration_phases
      ? {
          duration_phases: Object.fromEntries(
            Object.entries(raw.duration_phases).map(([k, v]) => [k, { ...v }]),
          ),
        }
      : {}),
    source: inferSource(raw.drug_id || ''),
  }
}

export class ValenceEngine {
  private drugs = new Map<string, DrugRecord>()
  private doses: DoseRecord[] = []
  private weightKg = 60.0
  private calibModel: CalibrationModelType = 'ratio'
  private labResults: LabResult[] = []

  // ─── Weight ─────────────────────────────────────────────────────

  setWeight(kg: number): void {
    if (Number.isFinite(kg) && kg > 0) {
      this.weightKg = kg
    }
  }

  getWeight(): number {
    return this.weightKg
  }

  // ─── Drugs ──────────────────────────────────────────────────────

  registerDrug(raw: RawDrugRecord): DrugRecord {
    const rec = normalizeDrugRecord(raw)
    this.drugs.set(rec.drug_id, rec)
    return rec
  }

  registerDrugs(list: RawDrugRecord[]): void {
    for (const raw of list) {
      this.registerDrug(raw)
    }
  }

  removeDrug(drugId: string): boolean {
    return this.drugs.delete(drugId)
  }

  getDrug(drugId: string): DrugRecord | undefined {
    return this.drugs.get(drugId)
  }

  getAllDrugs(): DrugRecord[] {
    return Array.from(this.drugs.values())
  }

  resolveDrugId(drugIdOrName: string): string | null {
    if (!drugIdOrName) return null
    if (this.drugs.has(drugIdOrName)) return drugIdOrName

    const shortCodeId = HRT_SHORT_CODE_ALIASES[drugIdOrName.trim().toUpperCase()]
    if (shortCodeId && this.drugs.has(shortCodeId)) return shortCodeId

    const lower = drugIdOrName.trim().toLowerCase()
    for (const d of this.drugs.values()) {
      if (d.name.toLowerCase() === lower) return d.drug_id
      if (d.zh_name && d.zh_name.toLowerCase() === lower) return d.drug_id
      if (d.aliases?.some(a => a.toLowerCase() === lower)) return d.drug_id
    }
    return null
  }

  // ─── Doses ──────────────────────────────────────────────────────

  addDose(dose: DoseRecord): void {
    const rec: DoseRecord = {
      ...dose,
      ...(dose.extras ? { extras: { ...dose.extras } } : {}),
    }
    const existingIdx = this.doses.findIndex(d => d.dose_id === rec.dose_id)
    if (existingIdx >= 0) {
      this.doses[existingIdx] = rec
    } else {
      this.doses.push(rec)
    }
  }

  updateDose(dose: DoseRecord): boolean {
    const idx = this.doses.findIndex(d => d.dose_id === dose.dose_id)
    if (idx < 0) return false
    this.doses[idx] = {
      ...dose,
      ...(dose.extras ? { extras: { ...dose.extras } } : {}),
    }
    return true
  }

  removeDose(doseId: string): boolean {
    const before = this.doses.length
    this.doses = this.doses.filter(d => d.dose_id !== doseId)
    return this.doses.length !== before
  }

  getAllDoses(): DoseRecord[] {
    return [...this.doses].sort((a, b) => a.timestamp - b.timestamp)
  }

  clearDoses(): void {
    this.doses = []
  }

  // ─── Calibration & Lab Results ──────────────────────────────────

  setCalibrationModel(model: CalibrationModelType): void {
    this.calibModel = model === 'ou-kalman' ? 'ou-kalman' : 'ratio'
  }

  getCalibrationModel(): CalibrationModelType {
    return this.calibModel
  }

  addLabResult(lab: LabResult): void {
    const rec: LabResult = {
      id: lab.id || generateUUID(),
      time_h: lab.time_h,
      conc_value: lab.conc_value,
      unit: lab.unit || 'pg/mL',
      group_id: lab.group_id || '',
    }
    const idx = this.labResults.findIndex(l => l.id === rec.id)
    if (idx >= 0) {
      this.labResults[idx] = rec
    } else {
      this.labResults.push(rec)
    }
  }

  removeLabResult(id: string): boolean {
    const before = this.labResults.length
    this.labResults = this.labResults.filter(l => l.id !== id)
    return this.labResults.length !== before
  }

  clearLabResults(): void {
    this.labResults = []
  }

  getLabResults(): LabResult[] {
    return [...this.labResults].sort((a, b) => b.time_h - a.time_h)
  }

  // ─── User Data Serialization (Compatible with v1 format) ───────

  serializeUserData(): string {
    const payload: UserDataPayload = {
      weight_kg: this.weightKg,
      calib_model: this.calibModel,
      lab_results: this.labResults,
    }
    return JSON.stringify(payload, null, 2)
  }

  loadUserData(jsonStr: string): void {
    const parsed = JSON.parse(jsonStr)
    if (!parsed || typeof parsed !== 'object') return

    if (typeof parsed.weight_kg === 'number' && parsed.weight_kg > 0) {
      this.weightKg = parsed.weight_kg
    }

    if (parsed.calib_model === 'ou-kalman' || parsed.calib_model === 'ratio') {
      this.calibModel = parsed.calib_model
    }
    if (Array.isArray(parsed.lab_results)) {
      this.labResults = parsed.lab_results.map((l: Partial<LabResult>) => ({
        id: l.id || generateUUID(),
        time_h: Number(l.time_h) || 0,
        conc_value: Number(l.conc_value) || 0,
        unit: l.unit || 'pg/mL',
        group_id: l.group_id || '',
      }))
      return
    }

    if (typeof parsed.calibration === 'string' && parsed.calibration) {
      try {
        const calib = JSON.parse(parsed.calibration)
        if (calib.model === 'ou-kalman' || calib.model === 'ratio') {
          this.calibModel = calib.model
        }
        if (typeof calib.lab_results_json === 'string' && calib.lab_results_json) {
          const labs = JSON.parse(calib.lab_results_json)
          if (Array.isArray(labs)) {
            this.labResults = labs.map((l: Partial<LabResult>) => ({
              id: l.id || generateUUID(),
              time_h: Number(l.time_h) || 0,
              conc_value: Number(l.conc_value) || 0,
              unit: l.unit || 'pg/mL',
              group_id: l.group_id || '',
            }))
          }
        }
      } catch {
        // Ignore malformed legacy calibration blob
      }
    }
  }

  // ─── Simulation ─────────────────────────────────────────────────

  runSimulation(options?: { excludeEffectDrugs?: boolean }): SimulationOutput[] {
    if (this.doses.length === 0 || this.weightKg <= 0) return []
    const excludeEffects = Boolean(options?.excludeEffectDrugs)

    const grouped = new Map<string, DoseWithDrug[]>()
    for (const dose of this.doses) {
      const drug = this.drugs.get(dose.drug_id)
      if (!drug) continue
      if (excludeEffects && isEffectJournalDrug(drug)) continue
      const gid = drug.group_id || drug.drug_id
      let list = grouped.get(gid)
      if (!list) {
        list = []
        grouped.set(gid, list)
      }
      list.push({ dose, drug })
    }

    const sortedKeys = Array.from(grouped.keys()).sort()
    const results: SimulationOutput[] = []
    for (const key of sortedKeys) {
      const items = grouped.get(key)!
      const out = this.simulateGroup(key, items)
      if (out) results.push(out)
    }
    return results
  }

  getCalibrationBand(sim: SimulationOutput): CalibrationBand | null {
    if (sim.time_h.length === 0 || this.labResults.length === 0) return null

    const matchingLabs = this.labResults.filter(l => {
      if (!l.group_id) return true
      const target = l.group_id.trim().toLowerCase()
      return (
        target === sim.drug_name.toLowerCase() ||
        target === sim.group_id.toLowerCase()
      )
    })
    if (matchingLabs.length === 0) return null

    return generateCalibrationBand(
      this.calibModel,
      sim.time_h,
      sim.concentrations,
      matchingLabs,
      sim.display_unit,
      sim.molecular_weight,
    )
  }

  // ─── Internal PK Helpers ────────────────────────────────────────

  private computeMolarFactor(drug: DrugRecord): number {
    const eq = drug.parameters.equivalence_factor
    if (eq !== undefined && eq > 0) return eq
    if (!drug.group_id || drug.molecular_weight <= 0) return 1.0

    for (const other of this.drugs.values()) {
      if (
        other.group_id === drug.group_id &&
        other.drug_id !== drug.drug_id &&
        !other.depot_model &&
        other.molecular_weight > 0
      ) {
        return other.molecular_weight / drug.molecular_weight
      }
    }
    return 1.0
  }

  private resolveGroupParent(groupId: string, items: DoseWithDrug[]): DrugRecord {
    if (groupId) {
      for (const drug of this.drugs.values()) {
        if (drug.group_id === groupId && !drug.depot_model && !drug.tracked_only) {
          return drug
        }
      }
    }
    return items[0]!.drug
  }

  private simulateGroup(groupId: string, items: DoseWithDrug[]): SimulationOutput | null {
    if (items.length === 0) return null

    // Skip groups where every item is tracked-only (e.g. Spiro, MPA, Leuprorelin, Triptorelin, Raloxifene)
    const activeItems = items.filter(it => !it.drug.tracked_only && it.drug.model_type !== 'tracked_only')
    if (activeItems.length === 0) return null

    const parent = this.resolveGroupParent(activeItems[0]!.drug.group_id, activeItems)
    const drugName = activeItems[0]!.drug.group_id || parent.name || groupId
    const zhName = parent.zh_name || activeItems[0]!.drug.zh_name
    const displayUnit = parent.display_unit || activeItems[0]!.drug.display_unit || 'mg/L'
    const molecularWeight = parent.molecular_weight || activeItems[0]!.drug.molecular_weight || 0

    // Dedicated saturable Widmark Blood Alcohol Concentration simulator
    if (parent.model_type === 'widmark_bac') {
      let minT = Infinity
      let maxT = -Infinity
      const widmarkDoses: DoseRecord[] = []
      for (const item of activeItems) {
        if (item.dose.dose_amount <= 0) continue
        widmarkDoses.push(item.dose)
        if (item.dose.timestamp < minT) minT = item.dose.timestamp
        if (item.dose.timestamp > maxT) maxT = item.dose.timestamp
      }
      if (widmarkDoses.length === 0) return null
      const startTime = minT - 6.0
      const endTime = maxT + 36.0
      const span = Math.max(1.0, endTime - startTime)
      const steps = Math.min(3000, Math.max(400, Math.ceil(span / 0.25)))
      const stepSize = span / (steps - 1)
      const timeH = new Array<number>(steps)
      for (let i = 0; i < steps; i++) timeH[i] = startTime + i * stepSize
      const concentrations = simulateWidmarkAlcohol(timeH, widmarkDoses, this.weightKg, parent.parameters)
      return {
        time_h: timeH,
        concentrations,
        drug_name: drugName,
        ...(zhName ? { zh_name: zhName } : {}),
        group_id: groupId,
        display_unit: displayUnit || 'mg/dL',
        molecular_weight: molecularWeight,
      }
    }

    const vdPerKg = parent.parameters.volume_of_distribution ?? activeItems[0]!.drug.parameters.volume_of_distribution ?? 1.0
    const vdMl = vdPerKg * this.weightKg * 1000.0
    if (vdMl <= 0) return null

    // Pair any patchApply + patchRemove events inside this hormone group once
    const patchWearMap = pairPatchRemovals(
      activeItems.map(x => x.dose),
      d => this.drugs.get(d.drug_id)?.group_id || d.drug_id,
    )

    let anyLongActing = false
    let anyUltraLong = false
    let anyFastRoute = false
    let minT = Infinity
    let maxT = -Infinity
    for (let i = 0; i < activeItems.length; i++) {
      const item = activeItems[i]!
      const route = (item.dose.route || 'oral').toLowerCase()
      if (
        (item.drug.depot_model && (route === 'injection' || route === 'sc')) ||
        route === 'patchapply' ||
        route === 'pellet'
      ) {
        anyLongActing = true
        if ((item.drug.parameters.k1_slow ?? 1) < 0.003 || route === 'pellet') {
          anyUltraLong = true
        }
      } else {
        anyFastRoute = true
      }
      const ts = item.dose.timestamp
      if (ts < minT) minT = ts
      if (ts > maxT) maxT = ts
    }

    const padBefore = 24.0
    const padAfter = anyUltraLong ? 24.0 * 30.0 : anyLongActing ? 24.0 * 14.0 : 24.0 * 7.0
    const startTime = minT - padBefore
    const endTime = maxT + padAfter
    const span = Math.max(1.0, endTime - startTime)

    const desiredMaxStep = anyFastRoute ? 0.5 : 2.0
    const rawSteps = Math.ceil(span / desiredMaxStep)
    const steps = Math.min(3000, Math.max(400, rawSteps))
    const stepSize = span / (steps - 1)
    const invStep = 1 / stepSize

    const unitFactor = mgPerMlToUnitFactor(displayUnit, molecularWeight)
    const scale = unitFactor / vdMl

    const kernelCache = new Map<string, { evalAmount: (tau: number, doseMg: number) => number; maxTau: number }>()
    const molarCache = new Map<string, number>()

    const getKernel = (drug: DrugRecord, dose: DoseRecord, wearH: number) => {
      const route = (dose.route || 'oral').toLowerCase()
      const ex = dose.extras
      const exKey = ex
        ? `${ex.sublingual_tier ?? ''}|${ex.sublingual_hold_min ?? ''}|${ex.sublingual_theta ?? ''}|${ex.gel_site ?? ''}|${ex.release_rate_ug_day ?? ''}|${wearH}`
        : `|${wearH}`
      const cacheKey = `${drug.drug_id}::${route}::${exKey}`
      let cached = kernelCache.get(cacheKey)
      if (cached) return cached

      let molarFactor = molarCache.get(drug.drug_id)
      if (molarFactor === undefined) {
        molarFactor = this.computeMolarFactor(drug)
        molarCache.set(drug.drug_id, molarFactor)
      }

      const alloFactor = drug.allometric_weight
        ? allometricClearanceFactor(this.weightKg)
        : 1.0

      cached = this.buildDoseKernel(drug, route, molarFactor, ex, wearH, alloFactor)
      kernelCache.set(cacheKey, cached)
      return cached
    }

    const totalMg = new Float64Array(steps)

    for (let j = 0; j < activeItems.length; j++) {
      const item = activeItems[j]!
      const route = (item.dose.route || 'oral').toLowerCase()
      if (route === 'patchremove') continue

      const doseAmt = item.dose.dose_amount
      const releaseRate =
        item.dose.extras?.release_rate_ug_day ??
        (item.dose.input_unit?.toLowerCase().includes('/d') ? doseAmt * 1000 : 0)

      const hasPatchRate = (route === 'patchapply' || route === 'pellet') && releaseRate > 0
      const hasPelletDefault = route === 'pellet' && (item.drug.parameters.default_rate_mg_h ?? 0) > 0
      if (doseAmt <= 0 && !hasPatchRate && !hasPelletDefault) continue

      const rp = item.drug.route_params?.[route]
      const defaultRateMgH = rp?.default_rate_mg_h ?? item.drug.parameters.default_rate_mg_h ?? 0
      const exhaustionWearH =
        route === 'pellet' && releaseRate <= 0 && defaultRateMgH > 0 && doseAmt > 0
          ? doseAmt / defaultRateMgH
          : 0
      const wearH =
        patchWearMap.get(item.dose.dose_id) ??
        item.dose.extras?.patch_wear_h ??
        (exhaustionWearH > 0 ? exhaustionWearH : undefined) ??
        rp?.default_wear_h ??
        (route === 'patchapply' ? 84 : route === 'pellet' ? 2160 : 0)

      const normalizedExtras: DoseExtras | undefined =
        releaseRate > 0
          ? { ...item.dose.extras, release_rate_ug_day: releaseRate }
          : item.dose.extras

      const { evalAmount, maxTau } = getKernel(
        item.drug,
        normalizedExtras ? { ...item.dose, extras: normalizedExtras } : item.dose,
        wearH,
      )
      if (maxTau <= 0) continue

      const t0 = item.dose.timestamp
      const iStart = Math.max(0, Math.ceil((t0 - startTime) * invStep))
      const iEnd = Math.min(steps - 1, Math.floor((t0 + maxTau - startTime) * invStep))

      for (let i = iStart; i <= iEnd; i++) {
        const tau = startTime + i * stepSize - t0
        if (tau >= 0) {
          totalMg[i]! += evalAmount(tau, doseAmt)
        }
      }
    }

    const timeH = new Array<number>(steps)
    const concentrations = new Array<number>(steps)
    for (let i = 0; i < steps; i++) {
      timeH[i] = startTime + i * stepSize
      concentrations[i] = totalMg[i]! * scale
    }

    return {
      time_h: timeH,
      concentrations,
      drug_name: drugName,
      ...(zhName ? { zh_name: zhName } : {}),
      group_id: groupId,
      display_unit: displayUnit,
      molecular_weight: molecularWeight,
    }
  }

  private buildDoseKernel(
    drug: DrugRecord,
    route: string,
    molarFactor: number,
    extras: DoseExtras | undefined,
    wearH: number,
    alloFactor: number,
  ): { evalAmount: (tau: number, doseMg: number) => number; maxTau: number } {
    if (route === 'patchremove' || drug.tracked_only || drug.model_type === 'tracked_only') {
      return { evalAmount: () => 0, maxTau: 0 }
    }

    const routeOverride = drug.route_params?.[route]
    const mergedParams = routeOverride
      ? { ...drug.parameters, ...routeOverride }
      : drug.parameters

    // Beyond ~16/k_min, exp(-k*tau) < 1.1e-7
    const horizonFromRate = (minRate: number, floorH = 168): number => {
      if (!Number.isFinite(minRate) || minRate <= 0) return 24 * 60
      return Math.max(floorH, Math.min(24 * 240, 16 / minRate))
    }

    // 1. Transdermal Patch Apply or Sustained SubQ Pellet (Zero-order / First-order with wear cutoff)
    if (
      route === 'patchapply' ||
      route === 'pellet' ||
      routeOverride?.zero_order_patch === 1 ||
      drug.model_type === 'zero_order_patch'
    ) {
      const baseK3 = mergedParams.k_clear ?? 0.41
      const k3 = baseK3 * alloFactor
      const rateUgDay = extras?.release_rate_ug_day ?? 0
      const safeWear = wearH > 0 ? wearH : mergedParams.default_wear_h ?? 84
      return {
        evalAmount: (tau, doseMg) =>
          patchOrPelletAmount(tau, doseMg, mergedParams, molarFactor, safeWear, rateUgDay, k3),
        maxTau: safeWear + horizonFromRate(Math.min(k3, mergedParams.patch_k1 ?? k3), 72),
      }
    }

    // 2. Dual-Pathway Sublingual (Mucosal + Swallowed with hold time / tier theta)
    if (route === 'sublingual' && routeOverride?.sublingual_dual === 1) {
      const k3 = (mergedParams.k_clear ?? drug.parameters.k_clear ?? 0.41) * alloFactor
      const slowRates = [
        mergedParams.oral_ka ?? 0.32,
        mergedParams.oral_k2 && mergedParams.oral_k2 > 0 ? mergedParams.oral_k2 : Infinity,
        k3,
      ]
      return {
        evalAmount: (tau, doseMg) =>
          sublingualDualAmount(tau, doseMg, mergedParams, molarFactor, extras, k3),
        maxTau: horizonFromRate(Math.min(...slowRates), 24 * 7),
      }
    }

    // 3. Site-Dependent Transdermal Gel (Arm / Thigh / Scrotal)
    if (route === 'gel' && mergedParams.gel_arm !== undefined) {
      const ka = mergedParams.ka ?? 0.0193
      const k3 = (mergedParams.k_clear ?? 0.41) * alloFactor
      const f = gelSiteBioavailability(mergedParams, extras) * molarFactor
      return {
        evalAmount: (tau, doseMg) => stable2StepAmount(tau, doseMg, f, ka, k3),
        maxTau: horizonFromRate(Math.min(ka, k3), 24 * 7),
      }
    }

    // 4. IV Bolus (Instantaneous input -> 1-compartment exponential elimination)
    if (route === 'intravenous' || mergedParams.iv_bolus === 1) {
      const hl = mergedParams.half_life ?? 0
      const ke =
        (hl > 0 ? Math.LN2 / hl : mergedParams.k_clear ?? 0.41) * alloFactor
      const f = (mergedParams.bioavailability ?? 1.0) * molarFactor
      return {
        evalAmount: (tau, doseMg) => ivBolusAmount(tau, doseMg, ke, f),
        maxTau: horizonFromRate(ke, 24 * 7),
      }
    }

    // 5. Depot Ester Prodrug (IM or SubQ injection; or oral E1-sulfate pool / oral ester)
    if (drug.depot_model) {
      if (route === 'injection' || route === 'sc') {
        const k1Scale = route === 'sc' ? (routeOverride?.sc_k1_scale ?? 0.5) : 1.0
        const k3 = (mergedParams.depot_clearance ?? mergedParams.k_clear ?? 0.041) * alloFactor
        const rates = [
          mergedParams.k1_fast ? mergedParams.k1_fast * k1Scale : undefined,
          mergedParams.k1_slow ? mergedParams.k1_slow * k1Scale : undefined,
          mergedParams.hydrolysis_k2,
          k3,
        ].filter((r): r is number => typeof r === 'number' && r > 0)
        const minRate = rates.length > 0 ? Math.min(...rates) : 0.005
        return {
          evalAmount: (tau, doseMg) =>
            depotInjectionAmount(tau, doseMg, mergedParams, molarFactor, k3, k1Scale),
          maxTau: horizonFromRate(minRate, 24 * 21),
        }
      }

      if (route === 'oral') {
        const k3 = (mergedParams.oral_ke ?? mergedParams.k_clear ?? 0.41) * alloFactor
        const rates = [
          mergedParams.oral_ka ?? mergedParams.ka ?? 0.32,
          mergedParams.oral_k2 && mergedParams.oral_k2 > 0 ? mergedParams.oral_k2 : Infinity,
          k3,
        ]
        return {
          evalAmount: (tau, doseMg) =>
            depotOralAmount(tau, doseMg, mergedParams, molarFactor, k3),
          maxTau: horizonFromRate(Math.min(...rates), 24 * 7),
        }
      }

      if (routeOverride) {
        const scaledParams = this.withAllometricKe(mergedParams, alloFactor)
        const model = createOneCompartment(scaledParams)
        const minRate = Math.min(model.ka > 0 ? model.ka : Infinity, model.ke > 0 ? model.ke : Infinity)
        return {
          evalAmount: (tau, doseMg) => oneCompartmentAmount(tau, doseMg * molarFactor, model),
          maxTau: horizonFromRate(minRate, 24 * 7),
        }
      }

      const k3 = (mergedParams.oral_ke ?? mergedParams.k_clear ?? 0.41) * alloFactor
      return {
        evalAmount: (tau, doseMg) => depotOralAmount(tau, doseMg, mergedParams, molarFactor, k3),
        maxTau: horizonFromRate(Math.min(mergedParams.oral_ka ?? 0.32, k3), 24 * 7),
      }
    }

    // 6. E2 Oral 3-step E1-sulfate pool (for non-depot E2 parent tablet)
    if (route === 'oral' && mergedParams.oral_k2 && mergedParams.oral_k2 > 0) {
      const k3 = (mergedParams.oral_ke ?? mergedParams.k_clear ?? 0.41) * alloFactor
      return {
        evalAmount: (tau, doseMg) =>
          depotOralAmount(tau, doseMg, mergedParams, molarFactor, k3),
        maxTau: horizonFromRate(Math.min(mergedParams.oral_ka ?? 0.32, mergedParams.oral_k2, k3), 24 * 7),
      }
    }

    // 7. Bi-Exponential Bateman (CPA)
    if (drug.model_type === 'bi_exponential') {
      const beta =
        mergedParams.beta ??
        (mergedParams.half_life && mergedParams.half_life > 0
          ? Math.LN2 / mergedParams.half_life
          : Math.LN2 / 43.9)
      const minRate = Math.min(mergedParams.ka ?? 0.5, mergedParams.alpha ?? 0.25, beta)
      return {
        evalAmount: (tau, doseMg) => biExponentialAmount(tau, doseMg, mergedParams, molarFactor),
        maxTau: horizonFromRate(minRate, 24 * 7),
      }
    }

    // 8. Two-Compartment Analytical Characteristic Model
    if (drug.model_type === 'two_compartment') {
      const model = createTwoCompartment(this.withAllometricKe(mergedParams, alloFactor))
      const minRate = Math.min(
        model.ka > 0 ? model.ka : Infinity,
        model.alpha > 0 ? model.alpha : Infinity,
        model.beta > 0 ? model.beta : Infinity,
      )
      return {
        evalAmount: (tau, doseMg) => twoCompartmentAmount(tau, doseMg * molarFactor, model),
        maxTau: horizonFromRate(minRate, 24 * 7),
      }
    }

    // 9. Standard One-Compartment Bateman
    const model = createOneCompartment(this.withAllometricKe(mergedParams, alloFactor))
    const minRate = Math.min(
      model.ka > 0 ? model.ka : Infinity,
      model.ke > 0 ? model.ke : Infinity,
    )
    return {
      evalAmount: (tau, doseMg) => oneCompartmentAmount(tau, doseMg * molarFactor, model),
      maxTau: horizonFromRate(minRate, 24 * 7),
    }
  }

  private withAllometricKe(
    params: Record<string, number>,
    alloFactor: number,
  ): Record<string, number> {
    if (Math.abs(alloFactor - 1.0) < 1e-9) return params
    const out = { ...params }
    if (out.half_life !== undefined && out.half_life > 0) {
      out.half_life = out.half_life / alloFactor
    }
    if (out.k_clear !== undefined && out.k_clear > 0) {
      out.k_clear = out.k_clear * alloFactor
    }
    return out
  }
}
