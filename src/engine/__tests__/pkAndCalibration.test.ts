import { describe, it, expect } from 'vitest'
import hrtDrugs from '../../data/hrtDrugs.json'
import journalDrugs from '../../data/journalDrugs.json'
import {
  ValenceEngine,
  analytic3CompartmentCascade,
  autoPickConcentrationUnit,
  convertConcentration,
  createOneCompartment,
  createTwoCompartment,
  doseToMg,
  formatConcentration,
  mgToDoseUnit,
  oneCompartmentAmount,
  twoCompartmentAmount,
  type RawDrugRecord,
} from '../index'

describe('Unit Conversions', () => {
  it('converts dose units accurately including g, µg, ng, pg, and liquid mL', () => {
    expect(doseToMg(2, 'g')).toBeCloseTo(2000, 6)
    expect(doseToMg(500, 'µg')).toBeCloseTo(0.5, 6)
    expect(doseToMg(100, 'ng')).toBeCloseTo(0.0001, 8)
    expect(doseToMg(2, 'mL', 1.017)).toBeCloseTo(2034, 4)

    expect(mgToDoseUnit(2000, 'g')).toBeCloseTo(2, 6)
    expect(mgToDoseUnit(0.5, 'µg')).toBeCloseTo(500, 6)
    expect(mgToDoseUnit(2034, 'mL', 1.017)).toBeCloseTo(2, 4)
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
    // Exact reduction when k12 = 0
    const mDeg = createTwoCompartment({ half_life: 10, ka: 1.0, bioavailability: 0.9, k12: 0, k21: 0.04 })
    const m1c = createOneCompartment({ half_life: 10, ka: 1.0, bioavailability: 0.9 })
    for (const tau of [0.5, 2, 10, 40]) {
      expect(twoCompartmentAmount(tau, 12.5, mDeg)).toBeCloseTo(oneCompartmentAmount(tau, 12.5, m1c), 6)
    }

    // Exact characteristic equation check for CPA parameters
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

describe('ValenceEngine & Drug Database', () => {
  it('verifies HRT and Journal datasets have valid parameters', () => {
    const en = (hrtDrugs as RawDrugRecord[]).find(d => d.drug_id === 'hrt_en')!
    expect(en.parameters!.k1_fast!).toBeGreaterThan(en.parameters!.k1_slow!)

    const cpa = (hrtDrugs as RawDrugRecord[]).find(d => d.drug_id === 'hrt_cpa')!
    expect(cpa.display_unit).toBe('ng/mL')

    for (const d of journalDrugs as RawDrugRecord[]) {
      expect(d.parameters?.half_life).toBeGreaterThan(0)
      expect(d.parameters?.ka).toBeGreaterThan(0)
      expect(d.parameters?.volume_of_distribution).toBeGreaterThan(0)
    }
  })

  it('differentiates Estradiol oral, sublingual, and gel routes', () => {
    const runSingle = (route: string, doseMg: number) => {
      const engine = new ValenceEngine()
      engine.registerDrugs(hrtDrugs as RawDrugRecord[])
      engine.setWeight(60)
      engine.addDose({ dose_id: 'd1', drug_id: 'hrt_e2', dose_amount: doseMg, timestamp: 1000, route })
      const out = engine.runSimulation()[0]!
      return Math.max(...out.concentrations)
    }

    const oralPeak = runSingle('oral', 2)
    const slPeak = runSingle('sublingual', 1)
    const gelPeak = runSingle('gel', 1.5)

    // Sublingual 1mg produces a much sharper peak than oral 2mg or gel 1.5mg
    expect(slPeak).toBeGreaterThan(oralPeak * 3)
    expect(oralPeak).toBeGreaterThan(25)
    expect(oralPeak).toBeLessThan(120)
    expect(gelPeak).toBeGreaterThan(15)
    expect(gelPeak).toBeLessThan(120)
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
    expect(sim.concentrations[0]).toBe(0) // 24h before dose

    // Add a blood draw in pmol/L (1101.4 pmol/L == 300 pg/mL for E2 MW=272.38)
    engine.addLabResult({
      id: 'lab1',
      time_h: 1048,
      conc_value: 300 * (1000 / 272.38),
      unit: 'pmol/L',
      group_id: 'E2',
    })

    const band = engine.getCalibrationBand(sim)
    expect(band).not.toBeNull()
    expect(band!.calibrated[0]).toBe(0) // stays zero before first dose!

    // Check CI ordering at peak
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
