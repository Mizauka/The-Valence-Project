#!/usr/bin/env node
/**
 * Scrapes all pharmacokinetic / substance data live from:
 *   1. https://hrt.mahiro.uk/
 *   2. https://journal.mahiro.uk/
 * and generates:
 *   - src/data/hrtDrugs.json
 *   - src/data/journalDrugs.json
 * preserving existing drug_ids and curated local overrides.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const HRT_OUT = path.join(ROOT, 'src', 'data', 'hrtDrugs.json')
const JOURNAL_OUT = path.join(ROOT, 'src', 'data', 'journalDrugs.json')

const HRT_ORIGIN = 'https://hrt.mahiro.uk'
const JOURNAL_ORIGIN = 'https://journal.mahiro.uk'
const CONCURRENCY = 24

function round(num, digits = 4) {
  if (!Number.isFinite(num)) return 0
  const factor = 10 ** digits
  return Math.round(num * factor) / factor
}

function solveKaFromTmax(ke, tmaxH) {
  if (!Number.isFinite(ke) || ke <= 0) return 0.8
  if (!Number.isFinite(tmaxH) || tmaxH <= 0) return 50
  const confluentTmax = 1 / ke
  if (Math.abs(tmaxH - confluentTmax) < 1e-4) return ke
  if (tmaxH < confluentTmax) {
    let lo = ke + 1e-12
    let hi = Math.max(ke * 2, 50)
    while (Math.log(hi / ke) / (hi - ke) > tmaxH && hi < 500) hi *= 2
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi)
      if (Math.log(mid / ke) / (mid - ke) > tmaxH) lo = mid
      else hi = mid
    }
    return 0.5 * (lo + hi)
  }
  let lo = 1e-4
  let hi = ke - 1e-12
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi)
    if (Math.log(mid / ke) / (mid - ke) > tmaxH) lo = mid
    else hi = mid
  }
  return 0.5 * (lo + hi)
}

async function fetchTextWithRetry(url, attempts = 4) {
  let lastErr
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Valence-Scraper/2.0' },
      })
      if (!res.ok) {
        if (res.status === 404) return null
        throw new Error(`HTTP ${res.status} for ${url}`)
      }
      return await res.text()
    } catch (err) {
      lastErr = err
      await new Promise(r => setTimeout(r, 250 * 2 ** i))
    }
  }
  throw lastErr
}

async function fetchJsonWithRetry(url, attempts = 4) {
  const txt = await fetchTextWithRetry(url, attempts)
  if (!txt) return null
  if (txt.trimStart().startsWith('<')) return null
  return JSON.parse(txt)
}

// ─── Part 1: Scrape hrt.mahiro.uk Live Bundle Constants ───────────

function extractJsNumberMap(js, anchorRegex) {
  const m = js.match(anchorRegex)
  if (!m) return null
  const body = m[1]
  const out = {}
  const re = /\[z\.([A-Z0-9]+)\]:\s*([^,}\]]+)/g
  let match
  while ((match = re.exec(body)) !== null) {
    const raw = match[2].trim().replace(/^\./, '0.')
    let val
    if (raw === 'Math.LN2/1200') val = Math.LN2 / 1200
    else val = Number(raw)
    if (Number.isFinite(val)) out[match[1]] = val
  }
  return out
}

async function scrapeHrtBundle() {
  console.log('[hrt] Fetching', HRT_ORIGIN)
  const html = await fetchTextWithRetry(HRT_ORIGIN + '/')
  const m = html?.match(/src="(\/assets\/index-[^"]+\.js)"/)
  if (!m) throw new Error('Failed to locate entry bundle on hrt.mahiro.uk')
  const jsUrl = HRT_ORIGIN + m[1]
  console.log('[hrt] Downloading bundle', jsUrl)
  const js = await fetchTextWithRetry(jsUrl)
  if (!js) throw new Error('Empty bundle from hrt.mahiro.uk')

  // Extract molecular weights from Xs = { [z.E2]: { name: "...", mw: ... }, ... }
  const mwTable = {}
  const mwRe = /\[z\.([A-Z0-9]+)\]:\{name:"([^"]+)",mw:([\d.]+)\}/g
  let mm
  while ((mm = mwRe.exec(js)) !== null) {
    mwTable[mm[1]] = { name: mm[2], mw: Number(mm[3]) }
  }
  if (Object.keys(mwTable).length < 15) {
    throw new Error(`Expected >= 15 drugs in hrt bundle, got ${Object.keys(mwTable).length}`)
  }

  // Extract numeric scalar constants from gi = { ... } & Gr / ya
  const giMatch = js.match(/gi=\{([^}]+)\}/)
  if (!giMatch) throw new Error('Could not find gi parameter block in hrt.mahiro.uk bundle')
  const gi = {}
  for (const part of giMatch[1].split(',')) {
    const [k, v] = part.split(':')
    if (k && v !== undefined) gi[k.trim()] = Number(v.trim())
  }

  const yaMatch = js.match(/ya=\{([^}]+)\}/)
  const ya = {}
  if (yaMatch) {
    for (const part of yaMatch[1].split(',')) {
      const [k, v] = part.split(':')
      if (!k || v === undefined) continue
      ya[k.trim()] = v.includes('Math.LN2/14.36') ? Math.LN2 / 14.36 : Number(v.trim())
    }
  }

  const e2DepotRegion = js.slice(js.indexOf('bd={Frac_fast'), js.indexOf('ya={'))
  const tDepotRegion = js.slice(js.indexOf('Fo={Frac_fast'), js.indexOf('bd={Frac_fast'))

  const e2FracFast = extractJsNumberMap(e2DepotRegion, /Frac_fast:\{([^}]+)\}/)
  const e2K1Fast = extractJsNumberMap(e2DepotRegion, /k1_fast:\{([^}]+)\}/)
  const e2K1Slow = extractJsNumberMap(e2DepotRegion, /k1_slow:\{([^}]+)\}/)
  const e2K2 = extractJsNumberMap(e2DepotRegion, /Dy=\{k2:\{([^}]+)\}/)

  const tFracFast = extractJsNumberMap(tDepotRegion, /Frac_fast:\{([^}]+)\}/)
  const tK1Fast = extractJsNumberMap(tDepotRegion, /k1_fast:\{([^}]+)\}/)
  const tK1Slow = extractJsNumberMap(tDepotRegion, /k1_slow:\{([^}]+)\}/)
  const tK2 = extractJsNumberMap(tDepotRegion, /Ry=\{k2:\{([^}]+)\}/)

  console.log(`[hrt] Parsed ${Object.keys(mwTable).length} molecules and live PK constants from hrt.mahiro.uk`)
  return { mwTable, gi, ya, e2FracFast, e2K1Fast, e2K1Slow, e2K2, tFracFast, tK1Fast, tK1Slow, tK2 }
}

function buildHrtDrugs(scraped, journalLookup) {
  const { mwTable, gi, ya, e2FracFast, e2K1Fast, e2K1Slow, e2K2, tFracFast, tK1Fast, tK1Slow, tK2 } = scraped
  const e2Mw = mwTable.E2.mw
  const tMw = mwTable.T.mw
  const e2KClear = gi.e2_kClear ?? 0.41
  const e2KClearInj = gi.e2_kClearInj ?? 0.041
  const tKClear = gi.t_kClear ?? 0.5
  const tKClearInj = gi.t_kClearInj ?? 0.035

  const e2OralBio = gi.e2_oral_bio ?? 0.03
  const e1PoolK2 = round(ya.kE1Pool ?? Math.LN2 / 14.36, 6)
  const kAbsE2 = ya.kAbsE2 ?? 0.32
  const kAbsEV = ya.kAbsEV ?? 0.05
  const kAbsSL = ya.kAbsSL ?? 1.8
  const kElimSL = ya.kElimSL ?? 1.2

  const e2GelParams = {
    ka: 0.0193,
    k_clear: e2KClear,
    bioavailability: gi.e2_gel_arm ?? 0.05,
    gel_arm: gi.e2_gel_arm ?? 0.05,
    gel_thigh: gi.e2_gel_thigh ?? 0.05,
    gel_scrotal: gi.e2_gel_scrotal ?? 0.25,
  }

  const e2PatchParams = {
    zero_order_patch: 1,
    patch_k1: 0.0075,
    k_clear: e2KClear,
    bioavailability: 1.0,
    default_wear_h: 84,
  }

  const makeE2Sublingual = (isEV, k2Mucosal) => ({
    sublingual_dual: 1,
    sl_ka: kAbsSL,
    sl_k_elim: kElimSL,
    hydrolysis_k2: k2Mucosal,
    sl_theta_quick: gi.e2_sl_quick ?? 0.01,
    sl_theta_casual: gi.e2_sl_casual ?? 0.04,
    sl_theta_standard: gi.e2_sl_standard ?? 0.11,
    sl_theta_strict: gi.e2_sl_strict ?? 0.18,
    oral_ka: isEV ? kAbsEV : kAbsE2,
    oral_k2: isEV ? 0 : e1PoolK2,
    oral_bioavailability: e2OralBio,
    k_clear: e2KClear,
  })

  const makeE2Oral = (isEV) => ({
    oral_ka: isEV ? kAbsEV : kAbsE2,
    oral_k2: isEV ? 0 : e1PoolK2,
    oral_ke: e2KClear,
    oral_bioavailability: e2OralBio,
    k_clear: e2KClear,
  })

  const makeE2Ester = (code, drugId, zhName, aliases, routes, overrideFrac = null) => {
    const mw = mwTable[code].mw
    const ffKey = `e2_ff_${code}`
    const ff = gi[ffKey] ?? (code === 'E2' ? 1.0 : 0.1)
    let fracFast = e2FracFast[code] ?? 0.5
    let k1Fast = e2K1Fast[code] ?? 0.01
    let k1Slow = e2K1Slow[code] ?? 0.005
    if (overrideFrac) {
      fracFast = overrideFrac.fracFast
      k1Fast = overrideFrac.k1Fast
      k1Slow = overrideFrac.k1Slow
    }
    const isEV = code === 'EV'
    const k2 = e2K2[code] ?? 0
    const jEster = journalLookup.get(mwTable[code].name.toLowerCase())

    const routeParams = {
      sublingual: makeE2Sublingual(isEV, k2),
      oral: makeE2Oral(isEV),
    }
    if (routes.some(r => r.route === 'gel')) routeParams.gel = { ...e2GelParams }
    if (routes.some(r => r.route === 'patchApply')) {
      routeParams.patchapply = { ...e2PatchParams }
      routeParams.patchremove = { zero_order_patch: 1, k_clear: e2KClear }
    }
    if (routes.some(r => r.route === 'transdermal')) {
      routeParams.transdermal = {
        ka: 0.0193,
        k_clear: e2KClear,
        bioavailability: gi.e2_gel_arm ?? 0.05,
      }
    }

    return {
      drug_id: drugId,
      name: mwTable[code].name,
      zh_name: zhName,
      aliases,
      category: 'Endocrine',
      model_type: code === 'E2' ? 'one_compartment' : 'multi_compartment',
      depot_model: code !== 'E2',
      allometric_weight: true,
      group_id: 'E2',
      molecular_weight: mw,
      display_unit: 'pg/mL',
      dose_unit: 'mg',
      routes,
      parameters: code === 'E2'
        ? {
            half_life: round(Math.LN2 / e2KClear, 4),
            volume_of_distribution: 2.0,
            ka: kAbsE2,
            bioavailability: e2OralBio,
            k_clear: e2KClear,
            oral_ka: kAbsE2,
            oral_k2: e1PoolK2,
            oral_ke: e2KClear,
            oral_bioavailability: e2OralBio,
          }
        : {
            half_life: -1,
            volume_of_distribution: 2.0,
            equivalence_factor: round(e2Mw / mw, 4),
            frac_fast: fracFast,
            k1_fast: k1Fast,
            k1_slow: k1Slow,
            hydrolysis_k2: k2,
            formation_frac: ff,
            depot_clearance: e2KClearInj,
            oral_ka: isEV ? kAbsEV : kAbsE2,
            oral_k2: isEV ? 0 : e1PoolK2,
            oral_ke: e2KClear,
            oral_bioavailability: e2OralBio,
          },
      route_params: routeParams,
      ...(jEster?.duration_phases ? { duration_phases: jEster.duration_phases } : {}),
    }
  }

  const cpaBeta = Math.LN2 / 43.9
  const cpaWFast = 5.2786
  const cpaWSlow = round((14 / (0.0035 * 60) - cpaWFast / 0.25) * cpaBeta, 6)

  const bicaKe = Math.LN2 / 139.2
  const bicaKa = round(solveKaFromTmax(bicaKe, 31), 6)

  const tGelParams = {
    ka: 0.05,
    k_clear: tKClear,
    bioavailability: gi.t_gel_arm ?? 0.1,
    gel_arm: gi.t_gel_arm ?? 0.1,
    gel_thigh: gi.t_gel_thigh ?? 0.1,
    gel_scrotal: gi.t_gel_scrotal ?? 0.5,
  }

  const tPatchParams = {
    zero_order_patch: 1,
    patch_k1: 0.03,
    k_clear: tKClear,
    bioavailability: 1.0,
    default_wear_h: 24,
  }

  const tPelletParams = {
    zero_order_patch: 1,
    patch_k1: 0.001,
    k_clear: tKClear,
    bioavailability: 1.0,
    default_rate_mg_h: 0.05,
    default_wear_h: 2160,
  }

  const makeTEster = (code, drugId, zhName, aliases) => {
    const mw = mwTable[code].mw
    const ff = gi[`t_ff_${code}`] ?? 0.043
    const baseRoutes = [
      { route: 'injection', unit: 'mg' },
      { route: 'sc', unit: 'mg' },
      ...(code === 'TU' ? [{ route: 'oral', unit: 'mg' }] : []),
      { route: 'pellet', unit: 'mg' },
    ]
    const routeParams = {
      sc: { sc_k1_scale: 0.5 },
      pellet: { ...tPelletParams },
      ...(code === 'TU'
        ? {
            oral: {
              oral_ka: 0.4,
              oral_k2: 0,
              oral_ke: tKClear,
              oral_bioavailability: 0.05,
              k_clear: tKClear,
            },
          }
        : {}),
    }

    return {
      drug_id: drugId,
      name: mwTable[code].name,
      zh_name: zhName,
      aliases,
      category: 'Endocrine',
      model_type: 'multi_compartment',
      depot_model: true,
      allometric_weight: true,
      group_id: 'T',
      molecular_weight: mw,
      display_unit: 'ng/dL',
      dose_unit: 'mg',
      routes: baseRoutes,
      parameters: {
        half_life: -1,
        volume_of_distribution: 1.0,
        equivalence_factor: round(tMw / mw, 4),
        frac_fast: tFracFast[code] ?? 0.35,
        k1_fast: round(tK1Fast[code] ?? 0.025, 6),
        k1_slow: round(tK1Slow[code] ?? 0.005, 6),
        hydrolysis_k2: tK2[code] ?? 0.2,
        formation_frac: ff,
        depot_clearance: tKClearInj,
        ...(code === 'TU'
          ? { oral_ka: 0.4, oral_ke: tKClear, oral_bioavailability: 0.05 }
          : {}),
      },
      route_params: routeParams,
    }
  }

  const jProg = journalLookup.get('progesterone (micronized)')

  const list = [
    // 1–6: Estradiol family
    makeE2Ester(
      'E2',
      'hrt_e2',
      '雌二醇',
      ['17β-Estradiol', 'Estrofem', 'Progynon', 'Oestrogel', '补佳乐原型', 'E2'],
      [
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
        { route: 'gel', unit: 'mg' },
        { route: 'patchApply', unit: 'µg/d' },
        { route: 'patchRemove', unit: 'mg' },
        { route: 'transdermal', unit: 'mg' },
      ],
    ),
    makeE2Ester(
      'EB',
      'hrt_eb',
      '苯甲酸雌二醇',
      ['EB', 'Progynon-B'],
      [
        { route: 'injection', unit: 'mg' },
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
      ],
    ),
    makeE2Ester(
      'EV',
      'hrt_ev',
      '戊酸雌二醇',
      ['Progynova', 'Delestrogen', 'EV', '补佳乐'],
      [
        { route: 'injection', unit: 'mg' },
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
      ],
    ),
    makeE2Ester(
      'EC',
      'hrt_ec',
      '环戊丙酸雌二醇',
      ['Depo-Estradiol', 'EC'],
      [
        { route: 'injection', unit: 'mg' },
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
      ],
    ),
    // Canonical EN swap (0.95 @ 0.005 + 0.05 @ 0.001) == (0.05 @ 0.001 + 0.95 @ 0.005)
    makeE2Ester(
      'EN',
      'hrt_en',
      '庚酸雌二醇',
      ['EEn', 'Perlutan', 'EN'],
      [
        { route: 'injection', unit: 'mg' },
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
      ],
      { fracFast: 0.95, k1Fast: 0.005, k1Slow: 0.001 },
    ),
    makeE2Ester(
      'EU',
      'hrt_eu',
      '十一酸雌二醇',
      ['EU', 'Estradiol Undecylate'],
      [
        { route: 'injection', unit: 'mg' },
        { route: 'oral', unit: 'mg' },
        { route: 'sublingual', unit: 'mg' },
      ],
    ),

    // 7–8: Antiandrogens (CPA & Bicalutamide)
    {
      drug_id: 'hrt_cpa',
      name: mwTable.CPA.name,
      zh_name: '醋酸环丙孕酮',
      aliases: ['Androcur', 'Cyprostat', 'CPA', '色普龙'],
      category: 'Endocrine',
      model_type: 'bi_exponential',
      depot_model: false,
      group_id: 'CPA',
      molecular_weight: mwTable.CPA.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [{ route: 'oral', unit: 'mg' }],
      parameters: {
        half_life: 43.9,
        volume_of_distribution: 14.0,
        ka: 0.5,
        bioavailability: 0.88,
        alpha: 0.25,
        beta: round(cpaBeta, 6),
        w_fast: cpaWFast,
        w_slow: cpaWSlow,
      },
      ...(journalLookup.get('cyproterone acetate')?.duration_phases
        ? { duration_phases: journalLookup.get('cyproterone acetate').duration_phases }
        : {}),
    },
    {
      drug_id: 'hrt_bica',
      name: mwTable.BICA.name,
      zh_name: '比卡鲁胺',
      aliases: ['Casodex', 'BICA', '康士得'],
      category: 'Endocrine',
      model_type: 'one_compartment',
      depot_model: false,
      group_id: 'BICA',
      molecular_weight: mwTable.BICA.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [{ route: 'oral', unit: 'mg' }],
      parameters: {
        half_life: 139.2,
        volume_of_distribution: 2.295,
        ka: bicaKa,
        bioavailability: 1.0,
        k_clear: round(bicaKe, 6),
      },
    },

    // 9–12: Testosterone family (ng/dL)
    {
      drug_id: 'hrt_t',
      name: mwTable.T.name,
      zh_name: '睾酮',
      aliases: ['AndroGel', 'Testogel', 'Natesto', 'T'],
      category: 'Endocrine',
      model_type: 'one_compartment',
      depot_model: false,
      allometric_weight: true,
      group_id: 'T',
      molecular_weight: tMw,
      display_unit: 'ng/dL',
      dose_unit: 'mg',
      routes: [
        { route: 'gel', unit: 'mg' },
        { route: 'patchApply', unit: 'µg/d' },
        { route: 'patchRemove', unit: 'mg' },
        { route: 'nasal', unit: 'mg' },
        { route: 'pellet', unit: 'mg' },
      ],
      parameters: {
        half_life: round(Math.LN2 / tKClear, 4),
        volume_of_distribution: 1.0,
        ka: 0.05,
        bioavailability: gi.t_gel_arm ?? 0.1,
        k_clear: tKClear,
      },
      route_params: {
        gel: tGelParams,
        patchapply: tPatchParams,
        patchremove: { zero_order_patch: 1, k_clear: tKClear },
        nasal: { ka: 2.0, bioavailability: 0.08, k_clear: tKClear },
        pellet: tPelletParams,
      },
    },
    makeTEster('TC', 'hrt_tc', '环戊丙酸睾酮', ['Depo-Testosterone', 'TC']),
    makeTEster('TE', 'hrt_te', '庚酸睾酮', ['Delatestryl', 'TE']),
    makeTEster('TU', 'hrt_tu', '十一酸睾酮', ['Nebido', 'Aveed', 'Andriol', 'TU']),

    // 13: Micronized Progesterone (from journal.mahiro.uk Endocrine)
    {
      drug_id: 'hrt_p4',
      name: 'Progesterone (micronized)',
      zh_name: '微粉化黄体酮',
      aliases: ['Prometrium', 'Utrogestan', 'P4', '孕酮', '益玛欣', '琪宁'],
      category: 'Endocrine',
      model_type: 'one_compartment',
      depot_model: false,
      group_id: 'P4',
      molecular_weight: 314.46,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [
        { route: 'oral', unit: 'mg' },
        { route: 'rectal', unit: 'mg' },
      ],
      parameters: {
        half_life: 6.0,
        volume_of_distribution: 17.0,
        ka: 0.8,
        bioavailability: 0.05,
        k_clear: round(Math.LN2 / 6.0, 4),
      },
      route_params: {
        oral: { half_life: 6.0, ka: 0.8, bioavailability: 0.05 },
        rectal: { half_life: 10.0, ka: 0.35, bioavailability: 0.25 },
      },
      ...(jProg?.duration_phases ? { duration_phases: jProg.duration_phases } : {}),
    },

    // 14–18: Tracked-only HRT medications (present on hrt.mahiro.uk without PK concentration curve)
    {
      drug_id: 'hrt_spiro',
      name: mwTable.SPIRO.name,
      zh_name: '螺内酯',
      aliases: ['Aldactone', 'SPIRO', '安体舒通'],
      category: 'Endocrine',
      model_type: 'tracked_only',
      tracked_only: true,
      depot_model: false,
      group_id: 'SPIRO',
      molecular_weight: mwTable.SPIRO.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [{ route: 'oral', unit: 'mg' }],
      parameters: { bioavailability: 0.7 },
    },
    {
      drug_id: 'hrt_mpa',
      name: mwTable.MPA.name,
      zh_name: '醋酸甲羟孕酮',
      aliases: ['Provera', 'Depo-Provera', 'MPA'],
      category: 'Endocrine',
      model_type: 'tracked_only',
      tracked_only: true,
      depot_model: false,
      group_id: 'MPA',
      molecular_weight: mwTable.MPA.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [
        { route: 'oral', unit: 'mg' },
        { route: 'injection', unit: 'mg' },
      ],
      parameters: { bioavailability: 0.9 },
    },
    {
      drug_id: 'hrt_leup',
      name: mwTable.LEUP.name,
      zh_name: '亮丙瑞林',
      aliases: ['Lupron', 'Enantone', 'LEUP', 'GnRHa'],
      category: 'Endocrine',
      model_type: 'tracked_only',
      tracked_only: true,
      depot_model: false,
      group_id: 'LEUP',
      molecular_weight: mwTable.LEUP.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [
        { route: 'injection', unit: 'mg' },
        { route: 'sc', unit: 'mg' },
      ],
      parameters: { bioavailability: 0.9 },
    },
    {
      drug_id: 'hrt_trip',
      name: mwTable.TRIP.name,
      zh_name: '曲普瑞林',
      aliases: ['Decapeptyl', 'Diphereline', 'TRIP', '达菲林', 'GnRHa'],
      category: 'Endocrine',
      model_type: 'tracked_only',
      tracked_only: true,
      depot_model: false,
      group_id: 'TRIP',
      molecular_weight: mwTable.TRIP.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [{ route: 'injection', unit: 'mg' }],
      parameters: { bioavailability: 0.9 },
    },
    {
      drug_id: 'hrt_rlx',
      name: mwTable.RLX.name,
      zh_name: '雷洛昔芬',
      aliases: ['Evista', 'RLX', 'SERM'],
      category: 'Endocrine',
      model_type: 'tracked_only',
      tracked_only: true,
      depot_model: false,
      group_id: 'RLX',
      molecular_weight: mwTable.RLX.mw,
      display_unit: 'ng/mL',
      dose_unit: 'mg',
      routes: [{ route: 'oral', unit: 'mg' }],
      parameters: { bioavailability: 0.02 },
    },
  ]

  return list
}

// ─── Part 2: Scrape & Convert ALL 3,041 journal.mahiro.uk Drugs ────

const DURATION_UNITS_H = {
  s: 1 / 3600,
  min: 1 / 60,
  h: 1,
  d: 24,
}

function parseRangeHours(str) {
  if (!str || typeof str !== 'string') return null
  const cleaned = str
    .replace(/\(.*?\)/g, ' ')
    .replace(/[~≈+]/g, '')
    .trim()
  const m = cleaned.match(/^([\d.]+)\s*(?:[–-]\s*([\d.]+))?\s*(s|sec|min|mins|h|hr|hrs|d|day|days)\b/i)
  if (!m) return null
  const uRaw = m[3].toLowerCase()
  const mult =
    uRaw.startsWith('s') ? DURATION_UNITS_H.s :
    uRaw.startsWith('m') ? DURATION_UNITS_H.min :
    uRaw.startsWith('h') ? DURATION_UNITS_H.h :
    DURATION_UNITS_H.d
  const lo = parseFloat(m[1]) * mult
  const hi = (m[2] ? parseFloat(m[2]) : parseFloat(m[1])) * mult
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null
  return 0.5 * (lo + hi)
}

function parseHalfLifeHours(sub) {
  const candidates = []
  if (typeof sub.halfLife === 'string') candidates.push(sub.halfLife)
  const body = sub.pharmacology?.body
  if (Array.isArray(body)) {
    for (const item of body) {
      if (item?.what === 'halfLife' && typeof item.says === 'string') {
        candidates.push(item.says)
      }
    }
  }
  for (const rawText of candidates) {
    // Strip infant/neonatal/animal qualifiers and parenthetical notes so we grab adult human t1/2
    const trimmed = rawText
      .replace(/infants?[^;.]*/gi, '')
      .replace(/neonat[^;.]*/gi, '')
      .replace(/\([^)]*\)/g, ' ')
    const m = trimmed.match(/([\d.]+)\s*(?:[–-]|to)\s*([\d.]+)?\s*(hours?|hrs?|h|minutes?|mins?|min|days?|d|weeks?|w)\b/i)
      || trimmed.match(/([\d.]+)\s*(hours?|hrs?|h|minutes?|mins?|min|days?|d|weeks?|w)\b/i)
    if (!m) continue
    const lo = parseFloat(m[1])
    const hi = m[2] && !Number.isNaN(parseFloat(m[2])) ? parseFloat(m[2]) : lo
    const unitRaw = (m[3] || m[2] || 'h').toLowerCase()
    const val = 0.5 * (lo + hi)
    if (!Number.isFinite(val) || val <= 0) continue
    const mult =
      unitRaw.startsWith('m') ? 1 / 60 :
      unitRaw.startsWith('d') ? 24 :
      unitRaw.startsWith('w') ? 168 : 1
    const hours = val * mult
    if (hours >= 0.05 && hours <= 24 * 90) return hours
  }
  return null
}

function parseDurationPhases(row) {
  if (!row || typeof row !== 'object') return null
  const onset = parseRangeHours(row.onset)
  const comeup = parseRangeHours(row.comeup)
  const peak = parseRangeHours(row.peak)
  const offset = parseRangeHours(row.offset)
  const after = parseRangeHours(row.afterEffects)
  const total = parseRangeHours(row.total)
  if (onset === null && comeup === null && peak === null && offset === null && total === null) {
    return null
  }
  const out = {}
  if (onset !== null) out.onset_h = round(onset, 3)
  if (comeup !== null) out.comeup_h = round(comeup, 3)
  if (peak !== null) out.peak_h = round(peak, 3)
  if (offset !== null) out.offset_h = round(offset, 3)
  if (after !== null) out.after_h = round(after, 3)
  if (total !== null) out.total_h = round(total, 3)
  return out
}

function mapJournalRoa(roaRaw) {
  const s = (roaRaw || 'Oral').trim().toLowerCase()
  if (s === 'intramuscular / subq' || s === 'im/sc') return ['injection', 'sc']
  if (s === 'transdermal (μg/day)' || s === 'transdermal (ug/day)') return ['patchApply', 'patchRemove']
  if (s === 'transdermal spray' || s === 'transdermal') return ['transdermal']
  if (s === 'vapourized' || s === 'vaporized') return ['vaporized']
  if (s === 'intramuscular') return ['intramuscular']
  if (s === 'intravenous') return ['intravenous']
  if (s === 'sublingual') return ['sublingual']
  if (s === 'insufflated') return ['insufflated']
  if (s === 'buccal') return ['buccal']
  if (s === 'rectal') return ['rectal']
  if (s === 'smoked') return ['smoked']
  if (s === 'inhaled') return ['inhaled']
  if (s === 'subcutaneous' || s === 'sc') return ['sc']
  if (s === 'oral') return ['oral']
  return [s.replace(/[^a-z0-9_]+/g, '_')]
}

function normalizeUnit(unitRaw) {
  const u = (unitRaw || 'mg').trim().replace(/μ/g, 'µ')
  if (/^µg\/day$/i.test(u) || /^ug\/day$/i.test(u)) return 'µg/d'
  if (/^ug$/i.test(u)) return 'µg'
  if (/^mg\/kg/i.test(u)) return 'mg/kg'
  return u || 'mg'
}

const DEFAULT_ROA_PK = {
  oral: { ka: 1.4, f: 0.75, tHalf: 5.0 },
  sublingual: { ka: 3.0, f: 0.85, tHalf: 4.5 },
  buccal: { ka: 2.8, f: 0.85, tHalf: 4.5 },
  insufflated: { ka: 5.0, f: 0.7, tHalf: 3.0 },
  rectal: { ka: 2.2, f: 0.85, tHalf: 4.5 },
  smoked: { ka: 15.0, f: 0.6, tHalf: 1.5 },
  inhaled: { ka: 15.0, f: 0.6, tHalf: 1.5 },
  vaporized: { ka: 15.0, f: 0.65, tHalf: 1.5 },
  intravenous: { ka: 60.0, f: 1.0, tHalf: 3.0, ivBolus: true },
  intramuscular: { ka: 2.2, f: 0.95, tHalf: 5.0 },
  injection: { ka: 0.8, f: 0.95, tHalf: 24.0 },
  sc: { ka: 0.6, f: 0.92, tHalf: 18.0 },
  transdermal: { ka: 0.15, f: 0.25, tHalf: 14.0 },
  patchapply: { ka: 0.02, f: 0.8, tHalf: 10.0 },
  patchremove: { ka: 0.02, f: 0, tHalf: 10.0 },
}

const CATEGORY_DEFAULTS = {
  Psychedelic: { tHalf: 4.5, vd: 2.5, ka: 2.2 },
  Depressant: { tHalf: 6.0, vd: 1.2, ka: 1.8 },
  Opioid: { tHalf: 4.0, vd: 3.0, ka: 1.6 },
  Stimulant: { tHalf: 5.0, vd: 3.2, ka: 1.8 },
  Antidepressant: { tHalf: 24.0, vd: 12.0, ka: 1.0 },
  Antipsychotic: { tHalf: 20.0, vd: 10.0, ka: 1.0 },
  Nootropic: { tHalf: 5.0, vd: 1.0, ka: 2.0 },
  Cannabinoid: { tHalf: 8.0, vd: 8.0, ka: 3.0 },
  Empathogen: { tHalf: 6.0, vd: 4.0, ka: 1.8 },
  Dissociative: { tHalf: 3.5, vd: 3.0, ka: 2.5 },
  Deliriant: { tHalf: 8.0, vd: 2.0, ka: 1.4 },
  Endocrine: { tHalf: 8.0, vd: 2.0, ka: 0.8 },
  Other: { tHalf: 6.0, vd: 1.5, ka: 1.5 },
}

function buildCompactAliases(entry, sub) {
  const seen = new Set()
  const mainLower = (entry.name || '').trim().toLowerCase()
  const zhLower = (entry.zh || sub?.zh || '').trim().toLowerCase()
  const out = []
  const pushAll = (val) => {
    if (!val) return
    const items = Array.isArray(val) ? val : String(val).split(/[,，;]+/)
    for (let raw of items) {
      raw = String(raw).trim()
      if (!raw || raw.length > 36 || /^\d+$/.test(raw)) continue
      const low = raw.toLowerCase()
      if (low === mainLower || low === zhLower || seen.has(low)) continue
      seen.add(low)
      out.push(raw)
      if (out.length >= 6) return
    }
  }
  pushAll(entry.aliases ?? sub?.aliases)
  pushAll(entry.zhAliases ?? sub?.zhOther)
  return out
}

function convertJournalSubstance(entry, sub, existingRecord) {
  const existingId = existingRecord?.drug_id
  const snakeId = entry.id.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toLowerCase()
  const drugId = existingId || `journal_${snakeId}`

  const catDef = CATEGORY_DEFAULTS[entry.category] || CATEGORY_DEFAULTS.Other
  const explicitHalfLife = sub ? parseHalfLifeHours(sub) : null
  const molarMass = typeof sub?.molarMass === 'number' && sub.molarMass > 0 ? round(sub.molarMass, 2) : 0
  const zhName = (entry.zh || sub?.zh || '').trim()
  const aliases = buildCompactAliases(entry, sub)

  // Special physical Widmark model for Beverage Alcohol / Ethanol
  if (entry.id === 'alcohol') {
    const phases = parseDurationPhases(sub?.durationRows?.[0])
    return {
      drug_id: drugId,
      name: entry.name,
      ...(zhName ? { zh_name: zhName } : {}),
      ...(aliases.length ? { aliases } : {}),
      category: entry.category,
      model_type: 'widmark_bac',
      depot_model: false,
      dose_unit: 'g',
      display_unit: 'mg/dL',
      ...(molarMass ? { molecular_weight: molarMass } : {}),
      routes: [{ route: 'oral', unit: 'g' }],
      parameters: {
        widmark_r: 0.615,
        widmark_vmax_mg_dl_h: 15.0,
        widmark_km_mg_dl: 5.0,
        ka: 2.5,
        half_life: 3.0,
        volume_of_distribution: 0.615,
        bioavailability: 1.0,
      },
      ...(phases ? { duration_phases: { oral: phases } } : {}),
    }
  }

  // Collect routes + per-ROA absorbed F and duration phases
  const doseRows = Array.isArray(sub?.doseRows) ? sub.doseRows : []
  const durRows = Array.isArray(sub?.durationRows) ? sub.durationRows : []

  const phaseByRoute = {}
  const roaF = {}
  const routeUnits = new Map()

  for (const dr of durRows) {
    const parsed = parseDurationPhases(dr)
    if (!parsed) continue
    for (const r of mapJournalRoa(dr.roa)) {
      if (r !== 'patchremove' && !phaseByRoute[r]) {
        phaseByRoute[r] = parsed
      }
    }
  }

  for (const row of doseRows) {
    const mapped = mapJournalRoa(row.roa)
    const unit = normalizeUnit(row.unit || sub?.doseUnit)
    let f = null
    if (row.absorbed && typeof row.absorbed.max === 'number' && row.absorbed.max > 0) {
      const minA = typeof row.absorbed.min === 'number' && row.absorbed.min > 0 ? row.absorbed.min : row.absorbed.max
      f = Math.min(1.0, Math.max(0.01, (0.5 * (minA + row.absorbed.max)) / 100))
    }
    for (const r of mapped) {
      const targetUnit = r === 'patchRemove' ? 'mg' : r === 'patchApply' ? 'µg/d' : unit
      if (!routeUnits.has(r)) routeUnits.set(r, targetUnit)
      const lk = r.toLowerCase()
      if (f !== null && roaF[lk] === undefined) roaF[lk] = round(f, 4)
    }
  }

  if (routeUnits.size === 0) {
    const fallbackUnit = normalizeUnit(entry.primaryBand?.unit || sub?.doseUnit || 'mg')
    const mapped = mapJournalRoa(entry.primaryBand?.roa || 'Oral')
    for (const r of mapped) routeUnits.set(r, r === 'patchApply' ? 'µg/d' : fallbackUnit)
  }

  // Also grab primaryDuration if durationRows was absent
  if (Object.keys(phaseByRoute).length === 0 && entry.primaryDuration) {
    const parsed = parseDurationPhases(entry.primaryDuration)
    if (parsed) {
      const firstR = Array.from(routeUnits.keys())[0] || 'oral'
      phaseByRoute[firstR] = parsed
    }
  }

  const routes = Array.from(routeUnits.entries()).map(([route, unit]) => ({ route, unit }))
  const primaryRoute = routes[0]?.route || 'oral'
  const primaryLow = primaryRoute.toLowerCase()

  // Compute half-life for a given duration phase if explicit t1/2 wasn't provided
  const deriveHalfLifeFromPhase = (ph, fallbackHalf) => {
    if (!ph) return fallbackHalf
    const firstEff = ph.onset_h ?? 0
    const peakStart = firstEff + (ph.comeup_h ?? 0)
    const peakEnd = peakStart + (ph.peak_h ?? 0)
    const over = peakEnd + (ph.offset_h ?? 0)
    const activeDecay = ph.offset_h
      ? Math.max(0.25, ph.offset_h + 0.5 * (ph.peak_h ?? 0))
      : ph.total_h
        ? Math.max(0.25, ph.total_h * 0.45)
        : 0
    const spanBased = over > peakStart ? (over - peakStart) / 2.2 : 0
    const candidate = Math.max(activeDecay / 2.2, spanBased)
    return candidate > 0 ? Math.min(168, Math.max(0.25, candidate)) : fallbackHalf
  }

  const basePhase = phaseByRoute[primaryRoute] || Object.values(phaseByRoute)[0] || null
  const primaryDef = DEFAULT_ROA_PK[primaryLow] || DEFAULT_ROA_PK.oral
  const baseHalfLife = explicitHalfLife ?? deriveHalfLifeFromPhase(basePhase, catDef.tHalf)
  const baseKe = Math.LN2 / baseHalfLife

  const deriveKaForRoute = (routeKey, keVal) => {
    const lk = routeKey.toLowerCase()
    if (lk === 'intravenous') return 60.0
    const ph = phaseByRoute[routeKey]
    if (ph && (ph.onset_h !== undefined || ph.comeup_h !== undefined || ph.peak_h !== undefined)) {
      const peakStart = (ph.onset_h ?? 0) + (ph.comeup_h ?? 0)
      const peakMid = peakStart + 0.5 * (ph.peak_h ?? 0)
      const targetTmax = Math.max(0.08, Math.min(48, peakMid > 0 ? peakMid : peakStart > 0 ? peakStart : 0.75))
      return round(solveKaFromTmax(keVal, targetTmax), 4)
    }
    return DEFAULT_ROA_PK[lk]?.ka ?? catDef.ka
  }

  const baseKa = deriveKaForRoute(primaryRoute, baseKe)
  const baseF = roaF[primaryLow] ?? DEFAULT_ROA_PK[primaryLow]?.f ?? 0.75

  // Preserve curated Vd & density from existing record (e.g. 1,4-Butanediol density 1.017)
  const existingParams = existingRecord?.parameters || {}
  const vd = existingParams.volume_of_distribution ?? catDef.vd
  const density = existingParams.density_g_per_ml

  const params = {
    half_life: round(baseHalfLife, 3),
    volume_of_distribution: round(vd, 2),
    k_clear: round(baseKe, 4),
    ka: baseKa,
    bioavailability: baseF,
    ...(density ? { density_g_per_ml: density } : {}),
  }

  // Build route_params for secondary routes OR special routes (IV bolus / zero-order patch)
  const routeParams = {}
  for (const { route } of routes) {
    const lk = route.toLowerCase()
    const def = DEFAULT_ROA_PK[lk] || DEFAULT_ROA_PK.oral
    if (lk === 'patchapply') {
      routeParams.patchapply = {
        zero_order_patch: 1,
        patch_k1: 0.02,
        k_clear: round(baseKe, 4),
        bioavailability: 1.0,
        default_wear_h: 72,
      }
      continue
    }
    if (lk === 'patchremove') {
      routeParams.patchremove = { zero_order_patch: 1, k_clear: round(baseKe, 4) }
      continue
    }
    if (lk === 'intravenous') {
      routeParams.intravenous = {
        iv_bolus: 1,
        half_life: round(baseHalfLife, 3),
        ka: 60.0,
        bioavailability: 1.0,
        k_clear: round(baseKe, 4),
      }
      continue
    }

    const rPhase = phaseByRoute[route]
    const rHalf = explicitHalfLife ?? deriveHalfLifeFromPhase(rPhase, lk === primaryLow ? baseHalfLife : Math.min(baseHalfLife, def.tHalf))
    const rKe = Math.LN2 / rHalf
    const rKa = deriveKaForRoute(route, rKe)
    const rF = roaF[lk] ?? def.f

    if (
      routes.length > 1 ||
      lk !== primaryLow ||
      Math.abs(rKa - baseKa) > 0.01 ||
      Math.abs(rF - baseF) > 0.01 ||
      Math.abs(rHalf - baseHalfLife) > 0.05
    ) {
      routeParams[lk] = {
        half_life: round(rHalf, 3),
        ka: rKa,
        bioavailability: rF,
        k_clear: round(rKe, 4),
      }
    }
  }

  const estimated = explicitHalfLife === null && Object.keys(phaseByRoute).length === 0
  const doseUnit = existingRecord?.dose_unit || routes[0]?.unit || 'mg'

  return {
    drug_id: drugId,
    name: entry.name,
    ...(zhName ? { zh_name: zhName } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(entry.category ? { category: entry.category } : {}),
    model_type: 'one_compartment',
    depot_model: false,
    ...(estimated ? { estimated_pk: true } : {}),
    ...(molarMass ? { molecular_weight: molarMass } : {}),
    dose_unit: doseUnit,
    routes,
    parameters: params,
    ...(Object.keys(routeParams).length ? { route_params: routeParams } : {}),
    ...(Object.keys(phaseByRoute).length ? { duration_phases: phaseByRoute } : {}),
  }
}

async function main() {
  const existingJournal = fs.existsSync(JOURNAL_OUT)
    ? JSON.parse(fs.readFileSync(JOURNAL_OUT, 'utf8'))
    : []
  const existingByName = new Map()
  for (const d of existingJournal) {
    if (d?.name) existingByName.set(d.name.trim().toLowerCase(), d)
  }

  const [scrapedHrt, journalIndex] = await Promise.all([
    scrapeHrtBundle(),
    fetchJsonWithRetry(`${JOURNAL_ORIGIN}/data/index.json`),
  ])

  if (!Array.isArray(journalIndex)) {
    throw new Error('Failed to fetch journal.mahiro.uk/data/index.json')
  }
  console.log(`[journal] Index loaded: ${journalIndex.length} substances. Downloading details...`)

  const subs = new Array(journalIndex.length).fill(null)
  let cursor = 0
  let completed = 0
  let missingCount = 0

  async function worker() {
    while (true) {
      const idx = cursor++
      if (idx >= journalIndex.length) return
      const item = journalIndex[idx]
      try {
        subs[idx] = await fetchJsonWithRetry(`${JOURNAL_ORIGIN}/data/substances/${encodeURIComponent(item.id)}.json`)
        if (!subs[idx]) missingCount++
      } catch (err) {
        console.warn(`[journal] Failed ${item.id}:`, err.message)
        missingCount++
      }
      completed++
      if (completed % 500 === 0 || completed === journalIndex.length) {
        console.log(`[journal] Fetched ${completed}/${journalIndex.length} (missing=${missingCount})`)
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

  const journalDrugs = []
  const journalLookup = new Map()
  const usedIds = new Set()

  for (let i = 0; i < journalIndex.length; i++) {
    const entry = journalIndex[i]
    const sub = subs[i]
    const existing = existingByName.get((entry.name || '').trim().toLowerCase())
    const rec = convertJournalSubstance(entry, sub, existing)
    if (usedIds.has(rec.drug_id)) {
      rec.drug_id = `${rec.drug_id}_${entry.id.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`
    }
    usedIds.add(rec.drug_id)
    journalDrugs.push(rec)
    journalLookup.set(rec.name.trim().toLowerCase(), rec)
  }

  const hrtDrugs = buildHrtDrugs(scrapedHrt, journalLookup)

  fs.writeFileSync(HRT_OUT, JSON.stringify(hrtDrugs, null, 2) + '\n', 'utf8')

  // Compact one-line-per-drug JSON formatting for journalDrugs.json to keep bundle size small
  const journalLines = journalDrugs.map(d => JSON.stringify(d))
  const journalText = '[\n' + journalLines.join(',\n') + '\n]\n'
  fs.writeFileSync(JOURNAL_OUT, journalText, 'utf8')

  const hrtBytes = fs.statSync(HRT_OUT).size
  const journalBytes = fs.statSync(JOURNAL_OUT).size
  const withZh = journalDrugs.filter(d => d.zh_name).length
  const withExactPk = journalDrugs.filter(d => !d.estimated_pk).length

  console.log('=== Scrape & Conversion Complete ===')
  console.log(`HRT drugs:     ${hrtDrugs.length} (${(hrtBytes / 1024).toFixed(1)} KB) -> ${HRT_OUT}`)
  console.log(`Journal drugs: ${journalDrugs.length} (${(journalBytes / 1024).toFixed(1)} KB) -> ${JOURNAL_OUT}`)
  console.log(`Journal stats: ${withZh} with Chinese names, ${withExactPk} with halfLife/duration curves`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
