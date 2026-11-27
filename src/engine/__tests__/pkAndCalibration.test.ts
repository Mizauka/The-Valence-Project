import { describe, it, expect } from 'vitest'
import hrtDrugs from '../../data/hrtDrugs.json'
import journalDrugs from '../../data/journalDrugs.json'
import {
  EFFECT_PHASE_LABELS,
  ValenceEngine,
  analytic3CompartmentCascade,
  autoPickConcentrationUnit,
  classifyDrugDdiGroup,
  convertConcentration,
  createOneCompartment,
  createTwoCompartment,
  doseToMg,
  evalEffectCourseAt,
  evaluateActiveInteractions,
  evaluateDoseSeverity,
  formatConcentration,
  getDosageTiers,
  getEffectPhase,
  hasJournalTag,
  isEffectJournalDrug,
  lookupClassInteraction,
  mgToDoseUnit,
  normalizeDrugRecord,
  oneCompartmentAmount,
  resolveEffectCourse,
  simulateEffectSeries,
  twoCompartmentAmount,
  type RawDrugRecord,
} from '../index'

describe('Unit Conversions', () => {
  it('converts dose units accurately including g, µg, ng, pg, mg/kg, µg/d, and liquid mL', () => {
    expect(doseToMg(2, 'g')).toBeCloseTo(2000, 6)
    expect(doseToMg(500, 'µg')).toBeCloseTo(0.5, 6)
    expect(doseToMg(100, 'ng')).toBeCloseTo(0.0001, 8)
    expect(doseToMg(2, 'mL', 1.017)).toBeCloseTo(2034, 4)
    expect(doseToMg(2, 'mg/kg', 1, 75)).toBeCloseTo(150, 6)
    expect(doseToMg(100, 'µg/d')).toBeCloseTo(0.1, 6)

    expect(mgToDoseUnit(2000, 'g')).toBeCloseTo(2, 6)
    expect(mgToDoseUnit(0.5, 'µg')).toBeCloseTo(500, 6)
    expect(mgToDoseUnit(2034, 'mL', 1.017)).toBeCloseTo(2, 4)
    expect(mgToDoseUnit(150, 'mg/kg', 1, 75)).toBeCloseTo(2, 6)
    expect(mgToDoseUnit(0.1, 'µg/d')).toBeCloseTo(100, 6)
  })

  it('converts mass and molar concentration units case-insensitively using MW', () => {
    // Estradiol MW = 272.38: 100 pg/mL == 367.13 pmol/L
    const e2Pmol = convertConcentration(100, 'pg/mL', 'pmol/L', 272.38)
    expect(e2Pmol).toBeCloseTo(367.134, 2)
    expect(convertConcentration(e2Pmol, 'pmol/L', 'pg/mL', 272.38)).toBeCloseTo(100, 4)
    expect(convertConcentration(e2Pmol, 'pmol/l', 'pg/ml', 272.38)).toBeCloseTo(100, 4)

    // CPA MW = 416.94: 50 ng/mL == 119.92 nmol/L (NOT divided by 3.671!)
    const cpaNmol = convertConcentration(50, 'ng/mL', 'nmol/L', 416.94)
    expect(cpaNmol).toBeCloseTo((50 * 1000) / 416.94, 2)
    expect(convertConcentration(cpaNmol, 'nmol/L', 'ng/mL', 416.94)).toBeCloseTo(50, 4)

    // Testosterone MW = 288.42: 288.42 ng/dL == 10 nmol/L
    const tNmol = convertConcentration(288.42, 'ng/dL', 'nmol/L', 288.42)
    expect(tNmol).toBeCloseTo(10, 4)
    expect(convertConcentration(1, 'nmol/L', 'ng/dL', 288.42)).toBeCloseTo(28.842, 3)

    // Alcohol 100 mg/dL == 1.0 g/L == 0.1 % BAC
    expect(convertConcentration(100, 'mg/dL', 'g/L')).toBeCloseTo(1.0, 5)
    expect(convertConcentration(100, 'mg/dL', '% BAC')).toBeCloseTo(0.1, 5)
  })

  it('picks readable concentration units relative to actual native unit', () => {
    // 2500 pg/mL -> 2.5 ng/mL (NOT 2.5 µg/mL!)
    const p1 = autoPickConcentrationUnit(2500, 'pg/mL')
    expect(p1.unit).toBe('ng/mL')
    expect(2500 * p1.factor).toBeCloseTo(2.5, 4)

    // 0.05 mg/L -> 50 ng/mL
    const p2 = autoPickConcentrationUnit(0.05, 'mg/L')
    expect(p2.unit).toBe('ng/mL')
    expect(0.05 * p2.factor).toBeCloseTo(50, 4)

    // Testosterone 500 ng/dL stays in ng/dL
    const pT = autoPickConcentrationUnit(500, 'ng/dL')
    expect(pT.unit).toBe('ng/dL')
    expect(500 * pT.factor).toBeCloseTo(500, 4)

    expect(formatConcentration(2500, 'pg/mL')).toBe('2.50 ng/mL')
  })
})

describe('Pharmacokinetic Models', () => {
  it('computes 1-compartment Bateman and continuous confluent limit ka == ke', () => {
    const m1 = createOneCompartment({ ka: 0.5, k_clear: 0.5, bioavailability: 0.8 })
    const m2 = createOneCompartment({ ka: 0.5 + 1e-6, k_clear: 0.5, bioavailability: 0.8 })
    expect(oneCompartmentAmount(2, 10, m1)).toBeCloseTo(oneCompartmentAmount(2, 10, m2), 4)
  })

  it('computes exact 2-compartment macro-rate constants and reduces to 1-comp when k12 == 0', () => {
    const mDeg = createTwoCompartment({ half_life: 10, ka: 1.0, bioavailability: 0.9, k12: 0, k21: 0.04 })
    const m1c = createOneCompartment({ half_life: 10, ka: 1.0, bioavailability: 0.9 })
    for (const tau of [0.5, 2, 10, 40]) {
      expect(twoCompartmentAmount(tau, 12.5, mDeg)).toBeCloseTo(oneCompartmentAmount(tau, 12.5, m1c), 6)
    }

    const cpa = createTwoCompartment({ half_life: 43.89, ka: 0.6, bioavailability: 0.88, k12: 0.14421, k21: 0.04 })
    const expectedBeta = Math.LN2 / 43.89
    expect(cpa.beta).toBeCloseTo(expectedBeta, 6)
    const k10 = (cpa.alpha * cpa.beta) / cpa.k21
    expect(cpa.alpha + cpa.beta).toBeCloseTo(k10 + 0.14421 + 0.04, 6)
  })

  it('computes continuous L-Hopital confluent limits for 3-compartment depot cascade', () => {
    const k = 0.05
    const exactTriple = analytic3CompartmentCascade(10, 5, 1, k, k, k)
    const nearTriple = analytic3CompartmentCascade(10, 5, 1, k, k + 1e-5, k - 1e-5)
    expect(exactTriple).toBeGreaterThan(0)
    expect(exactTriple).toBeCloseTo(nearTriple, 3)

    const exactDouble = analytic3CompartmentCascade(10, 5, 1, 0.05, 0.05, 0.02)
    const nearDouble = analytic3CompartmentCascade(10, 5, 1, 0.05, 0.05 + 1e-5, 0.02)
    expect(exactDouble).toBeCloseTo(nearDouble, 3)
  })
})

describe('ValenceEngine & Scraped Mahiro Databases', () => {
  it('validates complete 18-drug HRT catalog and 3,041-substance Journal catalog', () => {
    const hrtList = hrtDrugs as RawDrugRecord[]
    const journalList = journalDrugs as RawDrugRecord[]

    expect(hrtList.length).toBe(18)
    for (const id of [
      'hrt_e2', 'hrt_eb', 'hrt_ev', 'hrt_ec', 'hrt_en', 'hrt_eu',
      'hrt_cpa', 'hrt_bica', 'hrt_t', 'hrt_tc', 'hrt_te', 'hrt_tu',
      'hrt_p4', 'hrt_spiro', 'hrt_mpa', 'hrt_leup', 'hrt_trip', 'hrt_rlx',
    ]) {
      expect(hrtList.some(d => d.drug_id === id)).toBe(true)
    }

    const en = hrtList.find(d => d.drug_id === 'hrt_en')!
    expect(en.parameters!.k1_fast!).toBeGreaterThan(en.parameters!.k1_slow!)

    const cpa = hrtList.find(d => d.drug_id === 'hrt_cpa')!
    expect(cpa.display_unit).toBe('ng/mL')
    expect(cpa.model_type).toBe('bi_exponential')

    expect(journalList.length).toBeGreaterThanOrEqual(3000)
    const bdo = journalList.find(d => d.drug_id === 'journal_1_4_butanediol')!
    expect(bdo.parameters?.density_g_per_ml).toBe(1.017)

    const alc = journalList.find(d => d.drug_id === 'journal_alcohol')!
    expect(alc.model_type).toBe('widmark_bac')
    expect(alc.display_unit).toBe('mg/dL')

    const morph = journalList.find(d => d.drug_id === 'journal_morphine')!
    expect(morph.route_params?.intravenous?.iv_bolus).toBe(1)

    for (const d of journalList) {
      expect(d.parameters?.half_life).toBeGreaterThan(0)
      expect(d.parameters?.ka).toBeGreaterThan(0)
      expect(d.parameters?.volume_of_distribution).toBeGreaterThan(0)
      expect(d.parameters?.bioavailability).toBeGreaterThan(0)
    }
  })

  it('differentiates Estradiol oral, sublingual tiers, and gel sites', () => {
    const runSingle = (route: string, doseMg: number, extras?: Record<string, unknown>) => {
      const engine = new ValenceEngine()
      engine.registerDrugs(hrtDrugs as RawDrugRecord[])
      engine.setWeight(60)
      engine.addDose({
        dose_id: 'd1',
        drug_id: 'hrt_e2',
        dose_amount: doseMg,
        timestamp: 1000,
        route,
        extras: extras as never,
      })
      const out = engine.runSimulation()[0]!
      return Math.max(...out.concentrations)
    }

    const oralPeak = runSingle('oral', 2)
    const slQuick = runSingle('sublingual', 1, { sublingual_tier: 'quick' })
    const slStandard = runSingle('sublingual', 1, { sublingual_tier: 'standard' })
    const slStrict = runSingle('sublingual', 1, { sublingual_tier: 'strict' })
    const gelArm = runSingle('gel', 1.5, { gel_site: 'arm' })
    const gelScrotal = runSingle('gel', 1.5, { gel_site: 'scrotal' })

    expect(slStandard).toBeGreaterThan(oralPeak * 3)
    expect(slStrict).toBeGreaterThan(slStandard)
    expect(slStandard).toBeGreaterThan(slQuick)
    expect(oralPeak).toBeGreaterThan(25)
    expect(oralPeak).toBeLessThan(120)
    expect(gelArm).toBeGreaterThan(15)
    expect(gelArm).toBeLessThan(120)
    expect(gelScrotal / gelArm).toBeCloseTo(5.0, 2)
  })

  it('pairs patchApply and patchRemove for zero-order transdermal release with removal cutoff', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(hrtDrugs as RawDrugRecord[])
    engine.setWeight(70)
    engine.addDose({
      dose_id: 'p1',
      drug_id: 'hrt_e2',
      dose_amount: 0.1,
      timestamp: 1000,
      route: 'patchApply',
      input_unit: 'µg/d',
      extras: { release_rate_ug_day: 100 },
    })
    engine.addDose({
      dose_id: 'p2',
      drug_id: 'hrt_e2',
      dose_amount: 0,
      timestamp: 1048,
      route: 'patchRemove',
    })

    const out = engine.runSimulation()[0]!
    const sampleAt = (h: number) => {
      let bestIdx = 0
      let bestDiff = Infinity
      for (let i = 0; i < out.time_h.length; i++) {
        const diff = Math.abs(out.time_h[i]! - h)
        if (diff < bestDiff) { bestDiff = diff; bestIdx = i }
      }
      return out.concentrations[bestIdx]!
    }

    const at12 = sampleAt(1012)
    const at47 = sampleAt(1047.5)
    const after8h = sampleAt(1056)
    expect(at12).toBeGreaterThan(25)
    expect(at47).toBeGreaterThanOrEqual(at12)
    expect(after8h).toBeLessThan(at47 * 0.1)

    // Verify allometric weight scaling (W/70)^(-0.25) speeds clearance at lower body weight
    const e50 = new ValenceEngine()
    e50.registerDrugs(hrtDrugs as RawDrugRecord[])
    e50.setWeight(50)
    e50.addDose({
      dose_id: 'w50',
      drug_id: 'hrt_e2',
      dose_amount: 0.1,
      timestamp: 1000,
      route: 'patchApply',
      input_unit: 'µg/d',
      extras: { release_rate_ug_day: 100, patch_wear_h: 48 },
    })
    const ss70 = at47
    const out50 = e50.runSimulation()[0]!
    const idx50 = out50.time_h.findIndex(t => t >= 1047)
    const ss50 = out50.concentrations[idx50]!
    // At steady state C_ss = rate / (k3 * Vd): since k3 ~ W^(-0.25) and Vd ~ W, k3*Vd ~ W^(0.75)
    expect(ss50 / ss70).toBeCloseTo(Math.pow(70 / 50, 0.75), 1)
  })

  it('evaluates CPA bi-exponential, Bicalutamide long half-life, and micronized Progesterone', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(hrtDrugs as RawDrugRecord[])
    engine.setWeight(60)
    engine.addDose({ dose_id: 'cpa1', drug_id: 'hrt_cpa', dose_amount: 12.5, timestamp: 1000, route: 'oral' })
    engine.addDose({ dose_id: 'bica1', drug_id: 'hrt_bica', dose_amount: 50, timestamp: 1000, route: 'oral' })
    engine.addDose({ dose_id: 'p4_o', drug_id: 'hrt_p4', dose_amount: 100, timestamp: 1000, route: 'oral' })

    const sims = engine.runSimulation()
    const cpaSim = sims.find(s => s.group_id === 'CPA')!
    const bicaSim = sims.find(s => s.group_id === 'BICA')!
    const p4OralPeak = Math.max(...sims.find(s => s.group_id === 'P4')!.concentrations)

    const cpaPeak = Math.max(...cpaSim.concentrations)
    expect(cpaPeak).toBeGreaterThan(25)
    expect(cpaPeak).toBeLessThan(90)

    let bicaMaxIdx = 0
    for (let i = 1; i < bicaSim.concentrations.length; i++) {
      if (bicaSim.concentrations[i]! > bicaSim.concentrations[bicaMaxIdx]!) bicaMaxIdx = i
    }
    const bicaTmax = bicaSim.time_h[bicaMaxIdx]! - 1000
    expect(bicaTmax).toBeGreaterThan(28)
    expect(bicaTmax).toBeLessThan(34)

    const eRect = new ValenceEngine()
    eRect.registerDrugs(hrtDrugs as RawDrugRecord[])
    eRect.setWeight(60)
    eRect.addDose({ dose_id: 'p4_r', drug_id: 'hrt_p4', dose_amount: 100, timestamp: 1000, route: 'rectal' })
    const p4RectPeak = Math.max(...eRect.runSimulation()[0]!.concentrations)
    expect(p4RectPeak).toBeGreaterThan(p4OralPeak * 2)
  })

  it('models Testosterone IM vs SC, TU oral/IM, and skips tracked-only drugs', () => {
    const runT = (drugId: string, route: string, amt = 100) => {
      const engine = new ValenceEngine()
      engine.registerDrugs(hrtDrugs as RawDrugRecord[])
      engine.setWeight(70)
      engine.addDose({ dose_id: 'd1', drug_id: drugId, dose_amount: amt, timestamp: 1000, route })
      const out = engine.runSimulation()[0]!
      let peakIdx = 0
      for (let i = 1; i < out.concentrations.length; i++) {
        if (out.concentrations[i]! > out.concentrations[peakIdx]!) peakIdx = i
      }
      return { unit: out.display_unit, peak: out.concentrations[peakIdx]!, tmax: out.time_h[peakIdx]! - 1000 }
    }

    const teIm = runT('hrt_te', 'injection', 100)
    const teSc = runT('hrt_te', 'sc', 100)
    const tuIm = runT('hrt_tu', 'injection', 500)
    const tPellet = runT('hrt_t', 'pellet', 75)

    expect(teIm.unit).toBe('ng/dL')
    expect(teIm.peak).toBeGreaterThan(teSc.peak)
    expect(teSc.tmax).toBeGreaterThan(teIm.tmax)
    expect(tuIm.tmax).toBeGreaterThan(teIm.tmax)
    expect(tPellet.peak).toBeGreaterThan(50)

    const trackedEngine = new ValenceEngine()
    trackedEngine.registerDrugs(hrtDrugs as RawDrugRecord[])
    trackedEngine.addDose({ dose_id: 's1', drug_id: 'hrt_spiro', dose_amount: 100, timestamp: 1000, route: 'oral' })
    trackedEngine.addDose({ dose_id: 'g1', drug_id: 'hrt_leup', dose_amount: 3.75, timestamp: 1000, route: 'sc' })
    expect(trackedEngine.runSimulation()).toHaveLength(0)
  })

  it('models IV bolus and saturable Widmark Alcohol BAC', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(journalDrugs as RawDrugRecord[])
    engine.setWeight(60)
    engine.addDose({ dose_id: 'm1', drug_id: 'journal_morphine', dose_amount: 5, timestamp: 1000, route: 'intravenous' })
    const mSim = engine.runSimulation()[0]!
    const idxDose = mSim.time_h.findIndex(t => t >= 1000)
    expect(mSim.concentrations[idxDose]!).toBeGreaterThan(mSim.concentrations[idxDose + 5]!)

    const alcSingle = new ValenceEngine()
    alcSingle.registerDrugs(journalDrugs as RawDrugRecord[])
    alcSingle.setWeight(60)
    alcSingle.addDose({ dose_id: 'a1', drug_id: 'journal_alcohol', dose_amount: 25_000, timestamp: 1000, route: 'oral', input_unit: 'g' })
    const singleOut = alcSingle.runSimulation()[0]!
    const singlePeak = Math.max(...singleOut.concentrations)
    expect(singleOut.display_unit).toBe('mg/dL')
    expect(singlePeak).toBeGreaterThan(40)
    expect(singlePeak).toBeLessThan(80)

    const alcDouble = new ValenceEngine()
    alcDouble.registerDrugs(journalDrugs as RawDrugRecord[])
    alcDouble.setWeight(60)
    alcDouble.addDose({ dose_id: 'a1', drug_id: 'journal_alcohol', dose_amount: 25_000, timestamp: 1000, route: 'oral', input_unit: 'g' })
    alcDouble.addDose({ dose_id: 'a2', drug_id: 'journal_alcohol', dose_amount: 25_000, timestamp: 1002, route: 'oral', input_unit: 'g' })
    const doubleOut = alcDouble.runSimulation()[0]!
    expect(Math.max(...doubleOut.concentrations)).toBeGreaterThan(singlePeak * 1.4)
  })

  it('calibrates correctly in pmol/L and preserves zero before first dose', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(hrtDrugs as RawDrugRecord[])
    engine.setWeight(60)
    engine.setCalibrationModel('ou-kalman')
    engine.addDose({ dose_id: 'ev1', drug_id: 'hrt_ev', dose_amount: 5, timestamp: 1000, route: 'injection' })

    const sim = engine.runSimulation()[0]!
    expect(sim.drug_name).toBe('E2')
    expect(sim.display_unit).toBe('pg/mL')
    expect(sim.concentrations[0]).toBe(0)

    engine.addLabResult({
      id: 'lab1',
      time_h: 1048,
      conc_value: 300 * (1000 / 272.38),
      unit: 'pmol/L',
      group_id: 'E2',
    })

    const band = engine.getCalibrationBand(sim)
    expect(band).not.toBeNull()
    expect(band!.calibrated[0]).toBe(0)

    const mid = Math.floor(sim.time_h.length / 2)
    expect(band!.ci95_low[mid]!).toBeLessThanOrEqual(band!.ci68_low[mid]!)
    expect(band!.ci68_low[mid]!).toBeLessThanOrEqual(band!.calibrated[mid]!)
    expect(band!.calibrated[mid]!).toBeLessThanOrEqual(band!.ci68_high[mid]!)
    expect(band!.ci68_high[mid]!).toBeLessThanOrEqual(band!.ci95_high[mid]!)
  })

  it('loads legacy v1 WASM user.json format cleanly', () => {
    const engine = new ValenceEngine()
    const legacy = JSON.stringify({
      weight_kg: 55,
      calibration: JSON.stringify({
        model: 'ou-kalman',
        lab_results_json: JSON.stringify([
          { id: '', time_h: 495000, conc_value: 200, unit: 'pg/mL', group_id: 'E2' },
        ]),
      }),
    })
    engine.loadUserData(legacy)
    expect(engine.getWeight()).toBe(55)
    expect(engine.getCalibrationModel()).toBe('ou-kalman')
    expect(engine.getLabResults()).toHaveLength(1)
    expect(engine.getLabResults()[0]!.id).toBeTruthy()
  })

  it('simulates 1,600 multi-year doses smoothly within 100ms', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(hrtDrugs as RawDrugRecord[])
    engine.setWeight(60)
    const baseH = 480_000
    for (let i = 0; i < 1600; i++) {
      engine.addDose({
        dose_id: `stress-${i}`,
        drug_id: i % 4 === 0 ? 'hrt_ev' : 'hrt_e2',
        dose_amount: i % 4 === 0 ? 5 : 2,
        timestamp: baseH + i * 12,
        route: i % 4 === 0 ? 'injection' : 'oral',
      })
    }

    const t0 = performance.now()
    const out = engine.runSimulation()
    const elapsedMs = performance.now() - t0

    expect(out).toHaveLength(1)
    expect(out[0]!.concentrations.length).toBeGreaterThanOrEqual(400)
    expect(out[0]!.concentrations.every(v => Number.isFinite(v) && v >= 0)).toBe(true)
    expect(elapsedMs).toBeLessThan(100)
  })
})

describe('Journal Subjective Perceived Effect Curve & Tags', () => {
  it('identifies journal source drugs and custom drugs carrying the journal tag', () => {
    const lsd = normalizeDrugRecord((journalDrugs as RawDrugRecord[]).find(d => d.drug_id === 'journal_lsd')!)
    const ev = normalizeDrugRecord((hrtDrugs as RawDrugRecord[]).find(d => d.drug_id === 'hrt_ev')!)
    const customPlain = normalizeDrugRecord({
      drug_id: 'custom_plain_1',
      name: 'Plain Custom',
      parameters: { half_life: 4, ka: 1, volume_of_distribution: 1, bioavailability: 0.8 },
    })
    const customJournal = normalizeDrugRecord({
      drug_id: 'custom_journal_1',
      name: 'Matcha L-Theanine',
      tags: ['journal', 'relax'],
      parameters: { half_life: 3, ka: 1.5, volume_of_distribution: 1, bioavailability: 0.9, common_dose_mg: 200 },
    })

    expect(isEffectJournalDrug(lsd)).toBe(true)
    expect(isEffectJournalDrug(ev)).toBe(false)
    expect(hasJournalTag(customPlain)).toBe(false)
    expect(isEffectJournalDrug(customPlain)).toBe(false)
    expect(hasJournalTag(customJournal)).toBe(true)
    expect(isEffectJournalDrug(customJournal)).toBe(true)
  })

  it('includes journal and journal-tagged custom drugs in default PK simulation alongside exclude option', () => {
    const engine = new ValenceEngine()
    engine.registerDrugs(hrtDrugs as RawDrugRecord[])
    engine.registerDrugs(journalDrugs as RawDrugRecord[])
    engine.registerDrug({
      drug_id: 'custom_nootropic_j',
      name: 'Noopept',
      tags: ['journal'],
      dose_unit: 'mg',
      routes: [{ route: 'sublingual', unit: 'mg' }],
      parameters: { half_life: 2, ka: 3, volume_of_distribution: 1, bioavailability: 0.9 },
    })

    engine.addDose({ dose_id: 'd_j', drug_id: 'journal_caffeine', dose_amount: 100, timestamp: 1000, route: 'oral' })
    engine.addDose({ dose_id: 'd_cj', drug_id: 'custom_nootropic_j', dose_amount: 20, timestamp: 1000, route: 'sublingual' })
    const journalDefaultPk = engine.runSimulation()
    expect(journalDefaultPk.map(r => r.drug_name).sort()).toEqual(['Caffeine', 'Noopept'])
    expect(engine.runSimulation({ excludeEffectDrugs: true })).toHaveLength(0)

    // Co-administering HRT keeps HRT + Journal PK curves in default simulation
    engine.addDose({ dose_id: 'd_hrt', drug_id: 'hrt_e2', dose_amount: 2, timestamp: 1000, route: 'oral' })
    const combinedPk = engine.runSimulation()
    expect(combinedPk.map(r => r.drug_name).sort()).toEqual(['Caffeine', 'E2', 'Noopept'])
    expect(combinedPk.find(r => r.drug_name === 'E2')?.zh_name).toBe('雌二醇')
    expect(combinedPk.find(r => r.drug_name === 'Caffeine')?.zh_name).toBe('咖啡因')
    const pkOnly = engine.runSimulation({ excludeEffectDrugs: true })
    expect(pkOnly).toHaveLength(1)
    expect(pkOnly[0]!.group_id).toBe('E2')
  })

  it('evaluates exact piecewise cubic Bezier effect curves and phases for journal and tagged custom drugs', () => {
    const lsdRaw = (journalDrugs as RawDrugRecord[]).find(d => d.drug_id === 'journal_lsd')!
    const lsd = normalizeDrugRecord(lsdRaw)
    const course = resolveEffectCourse(lsd, {
      dose_id: 'lsd1',
      drug_id: 'journal_lsd',
      dose_amount: 0.1,
      timestamp: 1000,
      route: 'sublingual',
    })

    expect(course.hasExactDuration).toBe(true)
    expect(evalEffectCourseAt(-0.1, course)).toBe(0)
    expect(evalEffectCourseAt(0, course)).toBe(0)
    expect(evalEffectCourseAt(course.firstEffectsH, course)).toBeCloseTo(0.01, 4)
    expect(evalEffectCourseAt(course.peakStartH, course)).toBeCloseTo(course.ceiling, 4)
    expect(evalEffectCourseAt((course.peakStartH + course.peakEndH) / 2, course)).toBeCloseTo(course.ceiling, 4)
    expect(evalEffectCourseAt(course.peakEndH, course)).toBeCloseTo(course.ceiling, 4)
    expect(evalEffectCourseAt(course.overH + 0.01, course)).toBe(0)

    // Monotonicity checks along comeup and offset
    const midComeup = (course.firstEffectsH + course.peakStartH) / 2
    const midOffset = (course.peakEndH + course.overH) / 2
    expect(evalEffectCourseAt(midComeup, course)).toBeGreaterThan(0.01)
    expect(evalEffectCourseAt(midComeup, course)).toBeLessThan(course.ceiling)
    expect(evalEffectCourseAt(midOffset, course)).toBeGreaterThan(0)
    expect(evalEffectCourseAt(midOffset, course)).toBeLessThan(course.ceiling)

    // Phase classification
    expect(getEffectPhase(-0.1, course)).toBe('upcoming')
    expect(getEffectPhase(course.firstEffectsH * 0.5, course)).toBe('onset')
    expect(getEffectPhase(midComeup, course)).toBe('comeup')
    expect(getEffectPhase((course.peakStartH + course.peakEndH) / 2, course)).toBe('peak')
    expect(getEffectPhase(midOffset, course)).toBe('offset')
    expect(getEffectPhase(course.overH + 1, course)).toBe('after')
    expect(EFFECT_PHASE_LABELS.peak).toBeTruthy()

    // Custom drug tagged `journal` without explicit duration_phases synthesizes valid PK-backed effect curve
    const customJ = normalizeDrugRecord({
      drug_id: 'custom_tag_test',
      name: 'Custom Focus',
      tags: ['journal'],
      parameters: { half_life: 4, ka: 2.0, volume_of_distribution: 1, bioavailability: 0.85, common_dose_mg: 100 },
    })
    const synthSeries = simulateEffectSeries(
      [
        { dose_id: 'c1', drug_id: 'custom_tag_test', dose_amount: 50, timestamp: 1000, route: 'oral' },
        { dose_id: 'c2', drug_id: 'custom_tag_test', dose_amount: 100, timestamp: 1002, route: 'oral' },
      ],
      id => (id === 'custom_tag_test' ? customJ : undefined),
    )

    expect(synthSeries).toHaveLength(1)
    expect(synthSeries[0]!.hasExactDuration).toBe(false)
    expect(synthSeries[0]!.doses[1]!.course.ceiling).toBeGreaterThan(synthSeries[0]!.doses[0]!.course.ceiling)
    expect(Math.max(...synthSeries[0]!.intensity)).toBeGreaterThan(0.5)
    expect(Math.max(...synthSeries[0]!.intensity)).toBeLessThanOrEqual(1.0)
  })

  it('evaluates 4-tier harm-reduction dosage dots (4 for danger, 8 for 2x danger) and DDI interactions', () => {
    const dxmRaw = (journalDrugs as RawDrugRecord[]).find(d => d.drug_id === 'journal_dextromethorphan')!
    const dxm = normalizeDrugRecord(dxmRaw)
    const mdmaRaw = (journalDrugs as RawDrugRecord[]).find(d => d.drug_id === 'journal_mdma')!
    const mdma = normalizeDrugRecord(mdmaRaw)
    const alpRaw = (journalDrugs as RawDrugRecord[]).find(d => d.drug_id === 'journal_alprazolam')!
    const alp = normalizeDrugRecord(alpRaw)

    const tiers = getDosageTiers(dxm, 'oral')!
    expect(tiers.light).toBeLessThan(tiers.common)
    expect(tiers.common).toBeLessThan(tiers.strong)
    expect(tiers.strong).toBeLessThan(tiers.danger)

    expect(evaluateDoseSeverity(tiers.light, tiers).dots).toBe(1)
    expect(evaluateDoseSeverity(tiers.common, tiers).dots).toBe(2)
    expect(evaluateDoseSeverity(tiers.strong, tiers).dots).toBe(3)
    expect(evaluateDoseSeverity(tiers.danger, tiers).dots).toBe(4)
    expect(evaluateDoseSeverity(tiers.danger * 2, tiers).dots).toBe(8)

    expect(classifyDrugDdiGroup(dxm)).toBe('dxm')
    expect(classifyDrugDdiGroup(mdma)).toBe('mdma_empathogen')
    expect(classifyDrugDdiGroup(alp)).toBe('benzodiazepine')
    expect(lookupClassInteraction('dxm', 'mdma_empathogen')?.severity).toBe('danger')

    const map = new Map([
      [dxm.drug_id, dxm],
      [mdma.drug_id, mdma],
    ])
    const warnings = evaluateActiveInteractions(
      [
        { dose_id: 'w1', drug_id: dxm.drug_id, dose_amount: 300, timestamp: 1000, route: 'oral' },
        { dose_id: 'w2', drug_id: mdma.drug_id, dose_amount: 100, timestamp: 1001, route: 'oral' },
      ],
      id => map.get(id),
      1002,
      24,
    )
    expect(warnings).toHaveLength(1)
    expect(warnings[0]!.severity).toBe('danger')
  })
})
