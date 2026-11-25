import type {
  CalibrationBand,
  CalibrationModelType,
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
import { depotInjectionAmount, depotOralAmount } from './pk/depot'
import { generateCalibrationBand } from './calibration'
import { mgPerMlToUnitFactor } from './units'
import { generateUUID } from './uuid'

interface DoseWithDrug {
  dose: DoseRecord
  drug: DrugRecord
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

  const modelType: ModelType =
    raw.model_type === 'two_compartment' || raw.model_type === 'multi_compartment'
      ? raw.model_type
      : 'one_compartment'

  return {
    drug_id: raw.drug_id || '',
    name: raw.name || '',
    model_type: modelType,
    group_id: raw.group_id || '',
    dose_unit: doseUnit,
    routes,
    display_unit: raw.display_unit || '',
    molecular_weight: raw.molecular_weight ?? 0,
    depot_model: Boolean(raw.depot_model),
    parameters: { ...(raw.parameters ?? {}) },
    route_params: raw.route_params
      ? Object.fromEntries(
          Object.entries(raw.route_params).map(([k, v]) => [k, { ...v }]),
        )
      : undefined,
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
    const lower = drugIdOrName.toLowerCase()
    for (const d of this.drugs.values()) {
      if (d.name.toLowerCase() === lower) return d.drug_id
    }
    return null
  }

  // ─── Doses ──────────────────────────────────────────────────────

  addDose(dose: DoseRecord): void {
    const existingIdx = this.doses.findIndex(d => d.dose_id === dose.dose_id)
    if (existingIdx >= 0) {
      this.doses[existingIdx] = { ...dose }
    } else {
      this.doses.push({ ...dose })
    }
  }

  updateDose(dose: DoseRecord): boolean {
    const idx = this.doses.findIndex(d => d.dose_id === dose.dose_id)
    if (idx < 0) return false
    this.doses[idx] = { ...dose }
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

    // New v2 flat schema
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

    // Backward compatibility with v1 double-encoded WASM UserData format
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

  runSimulation(): SimulationOutput[] {
    if (this.doses.length === 0 || this.weightKg <= 0) return []

    const grouped = new Map<string, DoseWithDrug[]>()
    for (const dose of this.doses) {
      const drug = this.drugs.get(dose.drug_id)
      if (!drug) continue
      const gid = drug.group_id || drug.drug_id
      let list = grouped.get(gid)
      if (!list) {
        list = []
        grouped.set(gid, list)
      }
      list.push({ dose, drug })
    }

    // Deterministic order by group key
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
        if (drug.group_id === groupId && !drug.depot_model) {
          return drug
        }
      }
    }
    return items[0]!.drug
  }

  private simulateGroup(groupId: string, items: DoseWithDrug[]): SimulationOutput | null {
    if (items.length === 0) return null

    const parent = this.resolveGroupParent(items[0]!.drug.group_id, items)
    const drugName = items[0]!.drug.group_id || parent.name || groupId
    const displayUnit = parent.display_unit || items[0]!.drug.display_unit || 'mg/L'
    const molecularWeight = parent.molecular_weight || items[0]!.drug.molecular_weight || 0

    const vdPerKg = parent.parameters.volume_of_distribution ?? items[0]!.drug.parameters.volume_of_distribution ?? 1.0
    const vdMl = vdPerKg * this.weightKg * 1000.0
    if (vdMl <= 0) return null

    let anyDepotInjection = false
    let anyFastRoute = false
    let minT = Infinity
    let maxT = -Infinity
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!
      if (item.drug.depot_model && item.dose.route === 'injection') anyDepotInjection = true
      else anyFastRoute = true
      const ts = item.dose.timestamp
      if (ts < minT) minT = ts
      if (ts > maxT) maxT = ts
    }

    const padBefore = 24.0
    const padAfter = anyDepotInjection ? 24.0 * 14.0 : 24.0 * 7.0
    const startTime = minT - padBefore
    const endTime = maxT + padAfter
    const span = Math.max(1.0, endTime - startTime)

    // Balance resolution and performance: cap total steps so even multi-year histories stay fast
    const desiredMaxStep = anyFastRoute ? 0.5 : 2.0
    const rawSteps = Math.ceil(span / desiredMaxStep)
    const steps = Math.min(3000, Math.max(400, rawSteps))
    const stepSize = span / (steps - 1)
    const invStep = 1 / stepSize

    const unitFactor = mgPerMlToUnitFactor(displayUnit, molecularWeight)
    const scale = unitFactor / vdMl

    // Cache PK unit-dose evaluators + decay horizons per (drug_id, route) so 1,600+ doses
    // never repeatedly scan the drug catalog or evaluate expired doses far past elimination.
    const kernelCache = new Map<string, { evalUnit: (tau: number) => number; maxTau: number }>()
    const molarCache = new Map<string, number>()

    const getKernel = (drug: DrugRecord, routeRaw: string) => {
      const route = (routeRaw || 'oral').toLowerCase()
      const cacheKey = `${drug.drug_id}::${route}`
      let cached = kernelCache.get(cacheKey)
      if (cached) return cached

      let molarFactor = molarCache.get(drug.drug_id)
      if (molarFactor === undefined) {
        molarFactor = this.computeMolarFactor(drug)
        molarCache.set(drug.drug_id, molarFactor)
      }

      cached = this.buildUnitKernel(drug, route, molarFactor)
      kernelCache.set(cacheKey, cached)
      return cached
    }

    // Dose-outer / active-window-inner accumulation: O(N_doses * activeWindowSteps)
    // Cuts 1,600-dose multi-year simulation from ~6.4M exp() calls down to ~100k (<10ms).
    const totalMg = new Float64Array(steps)

    for (let j = 0; j < items.length; j++) {
      const item = items[j]!
      const doseAmt = item.dose.dose_amount
      if (doseAmt <= 0) continue

      const { evalUnit, maxTau } = getKernel(item.drug, item.dose.route)
      const t0 = item.dose.timestamp
      const iStart = Math.max(0, Math.ceil((t0 - startTime) * invStep))
      const iEnd = Math.min(steps - 1, Math.floor((t0 + maxTau - startTime) * invStep))

      for (let i = iStart; i <= iEnd; i++) {
        const tau = startTime + i * stepSize - t0
        if (tau >= 0) {
          totalMg[i]! += doseAmt * evalUnit(tau)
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
      group_id: groupId,
      display_unit: displayUnit,
      molecular_weight: molecularWeight,
    }
  }

  private buildUnitKernel(
    drug: DrugRecord,
    route: string,
    molarFactor: number,
  ): { evalUnit: (tau: number) => number; maxTau: number } {
    const routeOverride = drug.route_params?.[route]

    // Beyond ~16/k_min, exp(-k*tau) < 1.1e-7 (negligible relative to peak)
    const horizonFromRate = (minRate: number, floorH = 168): number => {
      if (!Number.isFinite(minRate) || minRate <= 0) return 24 * 60
      return Math.max(floorH, Math.min(24 * 180, 16 / minRate))
    }

    if (drug.depot_model) {
      if (route === 'injection') {
        const p = drug.parameters
        const rates = [p.k1_fast, p.k1_slow, p.hydrolysis_k2, p.depot_clearance].filter(
          (r): r is number => typeof r === 'number' && r > 0,
        )
        const minRate = rates.length > 0 ? Math.min(...rates) : 0.005
        return {
          evalUnit: (tau: number) => depotInjectionAmount(tau, 1.0, p, molarFactor),
          maxTau: horizonFromRate(minRate, 24 * 21),
        }
      }
      if (routeOverride) {
        const merged = { ...drug.parameters, ...routeOverride }
        const model = createOneCompartment(merged)
        const minRate = Math.min(model.ka > 0 ? model.ka : Infinity, model.ke > 0 ? model.ke : Infinity)
        return {
          evalUnit: (tau: number) => oneCompartmentAmount(tau, molarFactor, model),
          maxTau: horizonFromRate(minRate, 24 * 7),
        }
      }
      const p = drug.parameters
      const minRate = Math.min(
        p.oral_ka && p.oral_ka > 0 ? p.oral_ka : Infinity,
        p.oral_ke && p.oral_ke > 0 ? p.oral_ke : Infinity,
      )
      return {
        evalUnit: (tau: number) => depotOralAmount(tau, 1.0, p, molarFactor),
        maxTau: horizonFromRate(minRate, 24 * 7),
      }
    }

    const effectiveParams = routeOverride
      ? { ...drug.parameters, ...routeOverride }
      : drug.parameters

    if (drug.model_type === 'two_compartment') {
      const model = createTwoCompartment(effectiveParams)
      const minRate = Math.min(
        model.ka > 0 ? model.ka : Infinity,
        model.alpha > 0 ? model.alpha : Infinity,
        model.beta > 0 ? model.beta : Infinity,
      )
      return {
        evalUnit: (tau: number) => twoCompartmentAmount(tau, molarFactor, model),
        maxTau: horizonFromRate(minRate, 24 * 7),
      }
    }

    const model = createOneCompartment(effectiveParams)
    const minRate = Math.min(
      model.ka > 0 ? model.ka : Infinity,
      model.ke > 0 ? model.ke : Infinity,
    )
    return {
      evalUnit: (tau: number) => oneCompartmentAmount(tau, molarFactor, model),
      maxTau: horizonFromRate(minRate, 24 * 7),
    }
  }
}
