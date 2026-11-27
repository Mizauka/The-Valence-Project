// ─── Engine Store ─────────────────────────────────────────────────
// Central reactive service wrapping the pure TypeScript ValenceEngine.
// Handles: preset drug loading, drug/dose/calibration/plan CRUD, OPFS + external sync.

import { ref, readonly } from 'vue'
import { getTvpMessages } from '../i18n'
import {
  ValenceEngine,
  generateUUID,
  mgToDoseUnit,
  simulateEffectSeries,
  type CalibrationBand,
  type CalibrationModelType,
  type DisplayDose,
  type DoseEvent,
  type DoseExtras,
  type DoseInput,
  type DrugRecord,
  type EffectSeries,
  type ExportPayload,
  type GelSite,
  type LabResult,
  type Plan,
  type RawDrugRecord,
  type SimulationOutput,
  type SublingualTier,
} from '../engine'
import {
  getExternalDirHandle,
  opfsRead,
  opfsWrite,
  readExternalFile,
  readFallback,
  restoreExternalDir,
  writeExternalFile,
} from './persistence'

const _engine = new ValenceEngine()
let _initialized = false
let _initPromise: Promise<ValenceEngine> | null = null
let _persistChain: Promise<void> = Promise.resolve()

/** Incremented on every data mutation so views/charts stay reactively synced. */
const _revision = ref(0)
export const engineRevision = readonly(_revision)

function bumpRevision(): void {
  _revision.value += 1
}

/**
 * Serializes OPFS / File System Access writes so rapid edits never collide on
 * Chromium's `createWritable()` lock and never block synchronous UI updates.
 */
function enqueuePersist(task: () => Promise<void>): Promise<void> {
  const next = _persistChain.then(task, task).catch(err => {
    console.warn('[engineStore] persistence failed:', err)
  })
  _persistChain = next
  return next
}

// ─── Initialization ───────────────────────────────────────────────

export async function getEngine(): Promise<ValenceEngine> {
  if (_initialized) return _engine
  if (!_initPromise) {
    _initPromise = initEngine().catch(err => {
      _initPromise = null
      throw err
    })
  }
  return _initPromise
}

export function isEngineReady(): boolean {
  return _initialized
}

export async function waitForEngine(): Promise<ValenceEngine> {
  return getEngine()
}

async function initEngine(): Promise<ValenceEngine> {
  await restoreExternalDir()

  // Load preset datasets dynamically so Vite code-splits them cleanly
  const [hrtModule, journalModule] = await Promise.all([
    import('../data/hrtDrugs.json'),
    import('../data/journalDrugs.json'),
  ])
  const hrt = hrtModule.default as unknown as RawDrugRecord[]
  const journal = journalModule.default as unknown as RawDrugRecord[]
  _engine.registerDrugs([...hrt, ...journal])

  // Load user settings (weight + calibration)
  await loadUserDataFromOPFS()

  // Legacy migration for old localStorage weight key
  const savedWeightRaw = readFallback('weight')
  if (savedWeightRaw) {
    const w = parseFloat(savedWeightRaw)
    if (Number.isFinite(w) && w > 0 && _engine.getWeight() === 60) {
      _engine.setWeight(w)
      await saveUserData()
      try { localStorage.removeItem('valence_weight') } catch { /* ignore */ }
    }
  }

  // Load from external dir if authorized, otherwise OPFS
  const externalLoaded = getExternalDirHandle()
    ? await loadFromExternalDir()
    : false

  if (!externalLoaded) {
    await loadCustomDrugsFromOPFS()
    await loadDosesFromOPFS()
  }

  if (getExternalDirHandle()) {
    await saveAll()
  }

  _initialized = true
  bumpRevision()
  return _engine
}

// ─── Internal Loaders ─────────────────────────────────────────────

async function loadUserDataFromOPFS(): Promise<void> {
  const extRaw = getExternalDirHandle() ? await readExternalFile('user.json') : null
  const raw = extRaw ?? (await opfsRead('user.json'))
  if (raw) {
    try {
      _engine.loadUserData(raw)
    } catch (e) {
      console.warn('[engineStore] failed to load user data:', e)
    }
  }
  try {
    const cachedW = localStorage.getItem('valence-weight-kg')
    if (cachedW) {
      const w = parseFloat(cachedW)
      if (Number.isFinite(w) && w >= 10 && w <= 400 && (!raw || _engine.getWeight() === 60)) {
        _engine.setWeight(w)
      }
    }
  } catch {
    // ignore storage access errors
  }
}

async function loadCustomDrugsFromOPFS(): Promise<void> {
  const raw = await opfsRead('custom_drugs.json')
  if (!raw) return
  try {
    const drugs = JSON.parse(raw)
    if (Array.isArray(drugs)) {
      _engine.registerDrugs(drugs as RawDrugRecord[])
    }
  } catch (e) {
    console.warn('[engineStore] failed to parse custom_drugs:', e)
  }
}

const SL_TIERS: SublingualTier[] = ['quick', 'casual', 'standard', 'strict']
const GEL_SITES: GelSite[] = ['arm', 'thigh', 'scrotal']

function extractDoseExtras(raw?: DoseEvent['extras']): DoseExtras | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const out: DoseExtras = {}
  let hasAny = false

  if (raw.sublingual_tier && SL_TIERS.includes(raw.sublingual_tier)) {
    out.sublingual_tier = raw.sublingual_tier
    hasAny = true
  } else if (raw.sublingualTier !== undefined) {
    if (typeof raw.sublingualTier === 'number' && Number.isFinite(raw.sublingualTier)) {
      const idx = Math.min(SL_TIERS.length - 1, Math.max(0, Math.round(raw.sublingualTier)))
      out.sublingual_tier = SL_TIERS[idx]
      hasAny = true
    } else if (typeof raw.sublingualTier === 'string' && SL_TIERS.includes(raw.sublingualTier)) {
      out.sublingual_tier = raw.sublingualTier
      hasAny = true
    }
  }

  if (typeof raw.sublingual_hold_min === 'number' && Number.isFinite(raw.sublingual_hold_min) && raw.sublingual_hold_min > 0) {
    out.sublingual_hold_min = raw.sublingual_hold_min
    hasAny = true
  }

  const theta = raw.sublingual_theta ?? raw.sublingualTheta
  if (typeof theta === 'number' && Number.isFinite(theta)) {
    out.sublingual_theta = theta
    hasAny = true
  }

  if (raw.gel_site && GEL_SITES.includes(raw.gel_site)) {
    out.gel_site = raw.gel_site
    hasAny = true
  } else if (raw.gelSite !== undefined) {
    if (typeof raw.gelSite === 'number' && Number.isFinite(raw.gelSite)) {
      const idx = Math.min(GEL_SITES.length - 1, Math.max(0, Math.round(raw.gelSite)))
      out.gel_site = GEL_SITES[idx]
      hasAny = true
    } else if (typeof raw.gelSite === 'string' && GEL_SITES.includes(raw.gelSite)) {
      out.gel_site = raw.gelSite
      hasAny = true
    }
  }

  const rate = raw.release_rate_ug_day ?? raw.releaseRateUGPerDay
  if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
    out.release_rate_ug_day = rate
    hasAny = true
  }

  const wear = raw.patch_wear_h ?? raw.patchWearH
  if (typeof wear === 'number' && Number.isFinite(wear) && wear > 0) {
    out.patch_wear_h = wear
    hasAny = true
  }

  return hasAny ? out : undefined
}

function ingestDosesJson(raw: string): void {
  let data: Partial<ExportPayload>
  try {
    data = JSON.parse(raw) as Partial<ExportPayload>
  } catch {
    return
  }

  if (typeof data.weight === 'number' && data.weight > 0) {
    _engine.setWeight(data.weight)
  }

  if (!Array.isArray(data.events)) return

  for (const ev of data.events) {
    const drugId = resolveEventDrugId(ev)
    if (!drugId) continue
    const extras = extractDoseExtras(ev.extras)
    _engine.addDose({
      dose_id: ev.id || generateUUID(),
      drug_id: drugId,
      dose_amount: Number(ev.doseMG) || 0,
      timestamp: Number(ev.timeH) || 0,
      route: ev.route || 'oral',
      input_unit: ev.extras?.input_unit,
      ...(extras ? { extras } : {}),
    })
  }
}

function resolveEventDrugId(ev: DoseEvent): string | null {
  if (ev.extras?.drug_id && _engine.getDrug(ev.extras.drug_id)) {
    return ev.extras.drug_id
  }
  if (ev.extras?.drug_id) {
    // Preserve custom/unknown drug_id if referenced
    return ev.extras.drug_id
  }
  if (ev.ester) {
    return _engine.resolveDrugId(ev.ester)
  }
  return null
}

async function loadDosesFromOPFS(): Promise<void> {
  const raw = await opfsRead('doses.json')
  if (!raw) return
  ingestDosesJson(raw)
}

async function loadFromExternalDir(): Promise<boolean> {
  const [dosesRaw, drugsRaw] = await Promise.all([
    readExternalFile('doses.json'),
    readExternalFile('custom_drugs.json'),
  ])
  if (!dosesRaw && !drugsRaw) return false

  if (drugsRaw) {
    try {
      const drugs = JSON.parse(drugsRaw)
      if (Array.isArray(drugs)) {
        _engine.registerDrugs(drugs as RawDrugRecord[])
      }
    } catch (e) {
      console.warn('[engineStore] failed to parse external custom_drugs:', e)
    }
  }

  if (dosesRaw) {
    ingestDosesJson(dosesRaw)
  }

  return true
}

// ─── Persistence Savers ───────────────────────────────────────────

export async function saveUserData(): Promise<void> {
  const json = _engine.serializeUserData()
  await opfsWrite('user.json', json)
  if (getExternalDirHandle()) {
    await writeExternalFile('user.json', json)
  }
}

function buildDosesExportPayload(includeExtras = false, plans?: Plan[]): ExportPayload {
  const allDrugs = _engine.getAllDrugs()
  const drugNameMap = new Map<string, string>()
  for (const d of allDrugs) drugNameMap.set(d.drug_id, d.name)

  const events: DoseEvent[] = _engine.getAllDoses().map(d => ({
    id: d.dose_id,
    route: d.route || 'oral',
    ester: drugNameMap.get(d.drug_id) ?? d.drug_id,
    timeH: d.timestamp,
    doseMG: d.dose_amount,
    extras: {
      drug_id: d.drug_id,
      ...(d.input_unit ? { input_unit: d.input_unit } : {}),
      ...(d.extras ?? {}),
    },
  }))

  const payload: ExportPayload = {
    meta: { version: 2, exportedAt: new Date().toISOString() },
    weight: _engine.getWeight(),
    events,
  }

  if (includeExtras) {
    const customDrugs = allDrugs.filter(d => d.source === 'custom')
    if (customDrugs.length > 0) payload.customDrugs = customDrugs
    payload.calibration = {
      model: _engine.getCalibrationModel(),
      labResults: _engine.getLabResults(),
    }
    if (plans && plans.length > 0) payload.plans = plans
  }

  return payload
}

export async function saveAll(): Promise<void> {
  const customDrugs = _engine.getAllDrugs().filter(d => d.source === 'custom')
  const dosesPayload = buildDosesExportPayload(false)
  // Compact JSON for internal OPFS/localStorage persistence (much faster for 1,600+ records)
  const customJson = JSON.stringify(customDrugs)
  const dosesJson = JSON.stringify(dosesPayload)
  const userJson = _engine.serializeUserData()

  await Promise.all([
    opfsWrite('custom_drugs.json', customJson),
    opfsWrite('doses.json', dosesJson),
    opfsWrite('user.json', userJson),
  ])

  if (getExternalDirHandle()) {
    await Promise.all([
      writeExternalFile('custom_drugs.json', customJson),
      writeExternalFile('doses.json', dosesJson),
      writeExternalFile('user.json', userJson),
    ])
  }
}

// ─── Public API: Drugs ────────────────────────────────────────────

export function getAllDrugsSync(): DrugRecord[] {
  return _initialized ? _engine.getAllDrugs() : []
}

export async function getAllDrugsWithSource(): Promise<DrugRecord[]> {
  await getEngine()
  return _engine.getAllDrugs()
}

export async function getDrugById(drugId: string): Promise<DrugRecord | undefined> {
  await getEngine()
  return _engine.getDrug(drugId)
}

export async function addDrug(drugData: RawDrugRecord): Promise<DrugRecord> {
  if (!_initialized) await getEngine()
  const record = _engine.registerDrug(drugData)
  bumpRevision()
  void enqueuePersist(() => saveAll())
  return record
}

export async function deleteDrug(drugId: string): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.removeDrug(drugId)
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

// ─── Public API: Doses ────────────────────────────────────────────

function formatDisplayDoses(): DisplayDose[] {
  const doses = _engine.getAllDoses()
  const weightKg = _engine.getWeight()
  return doses.map(d => {
    const drug = _engine.getDrug(d.drug_id)
    const matchedRoute = drug?.routes.find(r => r.route.toLowerCase() === d.route.toLowerCase())
    const displayUnit = d.input_unit || matchedRoute?.unit || drug?.dose_unit || 'mg'
    const density = drug?.parameters.density_g_per_ml ?? 1.0
    let displayAmount = mgToDoseUnit(d.dose_amount, displayUnit, density, weightKg)
    if (d.route.toLowerCase() === 'patchapply' && d.extras?.release_rate_ug_day && d.dose_amount <= 0) {
      displayAmount = d.extras.release_rate_ug_day
    }

    return {
      dose_id: d.dose_id,
      drug_id: d.drug_id,
      dose_amount: d.dose_amount,
      display_amount: displayAmount,
      display_unit: displayUnit,
      timestamp: d.timestamp * 3600, // hours -> seconds
      time_h: d.timestamp,
      route_of_administration: d.route,
      drugName: drug?.zh_name || drug?.name || d.drug_id,
      ...(d.extras ? { extras: d.extras } : {}),
    }
  })
}

export function getAllDosesSync(): DisplayDose[] {
  return _initialized ? formatDisplayDoses() : []
}

export async function addDose(doseData: DoseInput): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.addDose({
    dose_id: doseData.dose_id || generateUUID(),
    drug_id: doseData.drug_id,
    dose_amount: doseData.dose_amount || 0,
    timestamp: doseData.timestamp,
    route: doseData.route_of_administration || doseData.route || 'oral',
    input_unit: doseData.input_unit,
    ...(doseData.extras ? { extras: doseData.extras } : {}),
  })
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

export async function addDosesBatch(doseList: DoseInput[]): Promise<void> {
  if (doseList.length === 0) return
  if (!_initialized) await getEngine()
  for (const doseData of doseList) {
    _engine.addDose({
      dose_id: doseData.dose_id || generateUUID(),
      drug_id: doseData.drug_id,
      dose_amount: doseData.dose_amount || 0,
      timestamp: doseData.timestamp,
      route: doseData.route_of_administration || doseData.route || 'oral',
      input_unit: doseData.input_unit,
      ...(doseData.extras ? { extras: doseData.extras } : {}),
    })
  }
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

export async function updateDose(doseData: DoseInput & { dose_id: string }): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.updateDose({
    dose_id: doseData.dose_id,
    drug_id: doseData.drug_id,
    dose_amount: doseData.dose_amount || 0,
    timestamp: doseData.timestamp,
    route: doseData.route_of_administration || doseData.route || 'oral',
    input_unit: doseData.input_unit,
    ...(doseData.extras ? { extras: doseData.extras } : {}),
  })
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

export async function removeDose(doseId: string): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.removeDose(doseId)
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

export async function clearAllDoses(): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.clearDoses()
  bumpRevision()
  void enqueuePersist(() => saveAll())
}

export async function getAllDoses(): Promise<DisplayDose[]> {
  if (!_initialized) await getEngine()
  return formatDisplayDoses()
}

// ─── Public API: Simulation ───────────────────────────────────────

export function runSimulationSync(options?: { excludeEffectDrugs?: boolean }): SimulationOutput[] {
  return _initialized ? _engine.runSimulation(options) : []
}

export function getCalibrationBandSync(sim: SimulationOutput): CalibrationBand | null {
  return _initialized ? _engine.getCalibrationBand(sim) : null
}

export async function runSimulation(options?: { excludeEffectDrugs?: boolean }): Promise<SimulationOutput[]> {
  if (!_initialized) await getEngine()
  return _engine.runSimulation(options)
}

export function runEffectSimulationSync(): EffectSeries[] {
  if (!_initialized) return []
  return simulateEffectSeries(_engine.getAllDoses(), id => _engine.getDrug(id))
}

export async function runEffectSimulation(): Promise<EffectSeries[]> {
  if (!_initialized) await getEngine()
  return simulateEffectSeries(_engine.getAllDoses(), id => _engine.getDrug(id))
}

export async function getCalibrationBand(sim: SimulationOutput): Promise<CalibrationBand | null> {
  if (!_initialized) await getEngine()
  return _engine.getCalibrationBand(sim)
}

// ─── Public API: Weight ───────────────────────────────────────────

export function getWeightSync(): number {
  return _initialized ? _engine.getWeight() : 60
}

export async function setWeight(kg: number): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.setWeight(kg)
  try {
    localStorage.setItem('valence-weight-kg', String(kg))
  } catch {
    // ignore storage quota errors
  }
  bumpRevision()
  await enqueuePersist(() => saveUserData())
}

export async function getWeight(): Promise<number> {
  if (!_initialized) await getEngine()
  return _engine.getWeight()
}

// ─── Public API: Calibration ──────────────────────────────────────

export function getCalibrationModelSync(): CalibrationModelType {
  return _initialized ? _engine.getCalibrationModel() : 'ratio'
}

export function getLabResultsSync(): LabResult[] {
  return _initialized ? _engine.getLabResults() : []
}

export async function getCalibrationModel(): Promise<CalibrationModelType> {
  if (!_initialized) await getEngine()
  return _engine.getCalibrationModel()
}

export async function setCalibrationModel(model: CalibrationModelType): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.setCalibrationModel(model)
  bumpRevision()
  void enqueuePersist(() => saveUserData())
}

export async function addLabResult(lab: LabResult): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.addLabResult(lab)
  bumpRevision()
  void enqueuePersist(() => saveUserData())
}

export async function removeLabResult(id: string): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.removeLabResult(id)
  bumpRevision()
  void enqueuePersist(() => saveUserData())
}

export async function clearLabResults(): Promise<void> {
  if (!_initialized) await getEngine()
  _engine.clearLabResults()
  bumpRevision()
  void enqueuePersist(() => saveUserData())
}

export async function getLabResults(): Promise<LabResult[]> {
  if (!_initialized) await getEngine()
  return _engine.getLabResults()
}

// ─── Public API: Plans Persistence ────────────────────────────────

export async function loadPlansStorage(): Promise<Plan[]> {
  const extRaw = getExternalDirHandle() ? await readExternalFile('plans.json') : null
  const raw = extRaw ?? (await opfsRead('plans.json')) ?? readFallback('plans')
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Plan[]) : []
  } catch {
    return []
  }
}

export async function savePlansStorage(plans: Plan[]): Promise<void> {
  const json = JSON.stringify(plans, null, 2)
  await opfsWrite('plans.json', json)
  if (getExternalDirHandle()) {
    await writeExternalFile('plans.json', json)
  }
}

// ─── Public API: Import / Export ──────────────────────────────────

export async function exportAllData(): Promise<string> {
  await getEngine()
  const plans = await loadPlansStorage()
  const payload = buildDosesExportPayload(true, plans)
  return JSON.stringify(payload, null, 2)
}

export async function importAllData(jsonStr: string): Promise<{ doses: number; drugs: number; labs: number }> {
  await getEngine()
  let data: Partial<ExportPayload>
  try {
    data = JSON.parse(jsonStr) as Partial<ExportPayload>
  } catch {
    throw new Error(getTvpMessages().errors.invalidJson)
  }

  let drugsImported = 0
  if (Array.isArray(data.customDrugs)) {
    for (const d of data.customDrugs) {
      if (d?.drug_id && d?.name) {
        _engine.registerDrug(d)
        drugsImported++
      }
    }
  }

  let dosesImported = 0
  if (Array.isArray(data.events)) {
    for (const ev of data.events) {
      const drugId = resolveEventDrugId(ev)
      if (!drugId) continue
      const extras = extractDoseExtras(ev.extras)
      _engine.addDose({
        dose_id: ev.id || generateUUID(),
        drug_id: drugId,
        dose_amount: Number(ev.doseMG) || 0,
        timestamp: Number(ev.timeH) || 0,
        route: ev.route || 'oral',
        input_unit: ev.extras?.input_unit,
        ...(extras ? { extras } : {}),
      })
      dosesImported++
    }
  }

  if (typeof data.weight === 'number' && data.weight > 0) {
    _engine.setWeight(data.weight)
  }

  let labsImported = 0
  if (data.calibration) {
    if (data.calibration.model === 'ou-kalman' || data.calibration.model === 'ratio') {
      _engine.setCalibrationModel(data.calibration.model)
    }
    if (Array.isArray(data.calibration.labResults)) {
      for (const lab of data.calibration.labResults) {
        _engine.addLabResult({
          id: lab.id || generateUUID(),
          time_h: Number(lab.time_h) || 0,
          conc_value: Number(lab.conc_value) || 0,
          unit: lab.unit || 'pg/mL',
          group_id: lab.group_id || '',
        })
        labsImported++
      }
    }
  }

  if (Array.isArray(data.plans) && data.plans.length > 0) {
    const existing = await loadPlansStorage()
    const merged = new Map<string, Plan>()
    for (const p of existing) merged.set(p.id, p)
    for (const p of data.plans) {
      if (p?.id) merged.set(p.id, p)
    }
    await savePlansStorage(Array.from(merged.values()))
  }

  bumpRevision()
  await saveAll()
  return { doses: dosesImported, drugs: drugsImported, labs: labsImported }
}
