import type { DoseRecord, DrugRecord } from '../types'
import { mgToDoseUnit } from '../units'

// ─── 1. 4-Tier Dosage Harm-Reduction Thresholds (Light / Common / Strong / Dangerous) ───

export type DoseSeverityTier = 'light' | 'common' | 'strong' | 'danger'

export interface DosageTiers {
  unit: string
  /** Light threshold (entry of tier 1) */
  light: number
  /** Common threshold (entry of tier 2) */
  common: number
  /** Strong threshold (entry of tier 3) */
  strong: number
  /** Dangerous / Heavy threshold (entry of tier 4 = 4 dots; 2× = 8 dots) */
  danger: number
  /** True when derived from category/common_dose_mg fallback rather than curated reference */
  estimated?: boolean
}

export interface DoseSeverityEvaluation {
  tier: DoseSeverityTier
  /** 1 = light, 2 = common, 3 = strong, 4 = danger, 8 = 2× danger, etc. */
  dots: number
  /** Ratio relative to danger threshold (e.g. 1.0 = danger, 2.0 = 2× danger) */
  dangerRatio: number
  /** Visual severity hex color */
  color: string
  tiers: DosageTiers
}

export const DOSE_TIER_COLORS: Record<DoseSeverityTier, string> = {
  light: '#16A34A',
  common: '#0284C7',
  strong: '#D97706',
  danger: '#DC2626',
}

/**
 * Curated PsychonautWiki / TripSit reference oral/primary dosage thresholds
 * in each substance's primary dose_unit.
 */
const CURATED_DOSAGE_TIERS: Record<string, DosageTiers> = {
  journal_dextromethorphan: { unit: 'mg', light: 100, common: 200, strong: 400, danger: 700 },
  journal_caffeine: { unit: 'mg', light: 50, common: 100, strong: 250, danger: 400 },
  journal_alcohol: { unit: 'g', light: 14, common: 28, strong: 56, danger: 85 },
  journal_ketamine: { unit: 'mg', light: 30, common: 75, strong: 150, danger: 250 },
  journal_lsd: { unit: 'µg', light: 50, common: 100, strong: 200, danger: 350 },
  journal_mdma: { unit: 'mg', light: 60, common: 100, strong: 150, danger: 200 },
  journal_mda: { unit: 'mg', light: 50, common: 80, strong: 120, danger: 160 },
  journal_amphetamine: { unit: 'mg', light: 10, common: 20, strong: 40, danger: 65 },
  journal_dexedrine: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 50 },
  journal_vyvanse: { unit: 'mg', light: 20, common: 40, strong: 70, danger: 100 },
  journal_methamphetamine: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 50 },
  journal_cocaine: { unit: 'mg', light: 20, common: 50, strong: 90, danger: 140 },
  journal_methylphenidate: { unit: 'mg', light: 10, common: 20, strong: 40, danger: 60 },
  journal_modafinil: { unit: 'mg', light: 50, common: 150, strong: 300, danger: 450 },
  journal_codeine: { unit: 'mg', light: 30, common: 90, strong: 180, danger: 270 },
  journal_morphine: { unit: 'mg', light: 10, common: 25, strong: 50, danger: 80 },
  journal_oxycodone: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 45 },
  journal_hydrocodone: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 50 },
  journal_tramadol: { unit: 'mg', light: 50, common: 150, strong: 250, danger: 350 },
  journal_methadone: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 45 },
  journal_heroin: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 45 },
  journal_kratom: { unit: 'g', light: 2, common: 4, strong: 7, danger: 10 },
  journal_alprazolam: { unit: 'mg', light: 0.25, common: 0.75, strong: 1.5, danger: 2.5 },
  journal_clonazepam: { unit: 'mg', light: 0.25, common: 0.75, strong: 1.5, danger: 3 },
  journal_diazepam: { unit: 'mg', light: 5, common: 10, strong: 25, danger: 40 },
  journal_lorazepam: { unit: 'mg', light: 0.5, common: 1.5, strong: 3, danger: 5 },
  journal_oxazepam: { unit: 'mg', light: 10, common: 25, strong: 45, danger: 75 },
  journal_clonazolam: { unit: 'µg', light: 100, common: 250, strong: 500, danger: 800 },
  journal_zolpidem: { unit: 'mg', light: 5, common: 10, strong: 20, danger: 30 },
  journal_zopiclone: { unit: 'mg', light: 3.75, common: 7.5, strong: 15, danger: 22.5 },
  journal_pregabalin: { unit: 'mg', light: 150, common: 300, strong: 600, danger: 900 },
  journal_ghb: { unit: 'g', light: 1, common: 2, strong: 3, danger: 4 },
  journal_gbl: { unit: 'mL', light: 0.5, common: 1.2, strong: 2, danger: 2.8 },
  journal_diphenhydramine: { unit: 'mg', light: 50, common: 150, strong: 300, danger: 500 },
  journal_nicotine: { unit: 'mg', light: 1, common: 2, strong: 4, danger: 8 },
  journal_cannabis: { unit: 'mg', light: 5, common: 15, strong: 30, danger: 60 },
  journal_2c_b: { unit: 'mg', light: 10, common: 20, strong: 30, danger: 45 },
  journal_2c_e: { unit: 'mg', light: 8, common: 15, strong: 22, danger: 30 },
  journal_mushrooms: { unit: 'g', light: 1, common: 2.5, strong: 4, danger: 6 },
  journal_dmt: { unit: 'mg', light: 10, common: 25, strong: 45, danger: 70 },
  journal_4_aco_dmt: { unit: 'mg', light: 10, common: 20, strong: 35, danger: 50 },
  journal_4_ho_met: { unit: 'mg', light: 10, common: 20, strong: 30, danger: 45 },
  journal_3_meo_pcp: { unit: 'mg', light: 3, common: 8, strong: 14, danger: 20 },
  journal_mescaline: { unit: 'mg', light: 150, common: 300, strong: 500, danger: 700 },
  journal_25i_nbome: { unit: 'µg', light: 250, common: 500, strong: 800, danger: 1200 },
  journal_25c_nbome: { unit: 'µg', light: 200, common: 400, strong: 700, danger: 1000 },
  journal_doc: { unit: 'mg', light: 1, common: 2.5, strong: 4, danger: 6 },
  journal_dom: { unit: 'mg', light: 2.5, common: 5, strong: 8, danger: 12 },
}

const CATEGORY_DEFAULT_COMMON_MG: Record<string, number> = {
  Stimulant: 25,
  Depressant: 15,
  Opioid: 20,
  Dissociative: 60,
  Psychedelic: 20,
  Empathogen: 80,
  Cannabinoid: 15,
  Nootropic: 100,
  Endocrine: 2,
}

/**
 * Resolve 4-tier harm-reduction dosage thresholds (light / common / strong / danger)
 * for any Journal or `journal`-tagged custom substance.
 */
export function getDosageTiers(drug: DrugRecord | null | undefined, route?: string): DosageTiers | null {
  if (!drug) return null
  const curated = CURATED_DOSAGE_TIERS[drug.drug_id]
  if (curated) {
    // Route scaling for insufflated/IV/smoked where potency is higher
    const r = (route || '').toLowerCase()
    const scale =
      r === 'intravenous' ? 0.5 :
      r === 'insufflated' || r === 'rectal' || r === 'smoked' || r === 'vaporized' ? 0.75 :
      1.0
    if (scale === 1.0) return curated
    const roundNice = (v: number) => Number((v * scale).toPrecision(3))
    return {
      unit: curated.unit,
      light: roundNice(curated.light),
      common: roundNice(curated.common),
      strong: roundNice(curated.strong),
      danger: roundNice(curated.danger),
    }
  }

  const matchedRoute = route
    ? drug.routes.find(r => r.route.toLowerCase() === route.toLowerCase())
    : drug.routes[0]
  const unit = matchedRoute?.unit || drug.dose_unit || 'mg'
  const density = drug.parameters.density_g_per_ml ?? 1.0

  let commonDisplay: number
  if (drug.parameters.common_dose_mg && drug.parameters.common_dose_mg > 0) {
    commonDisplay = mgToDoseUnit(drug.parameters.common_dose_mg, unit, density)
  } else {
    const unitLower = unit.toLowerCase().replace(/μ/g, 'µ')
    if (unitLower === 'µg' || unitLower === 'ug' || unitLower === 'mcg') {
      commonDisplay = 150
    } else if (unitLower === 'g') {
      commonDisplay = 3
    } else if (unitLower === 'ml') {
      commonDisplay = 1.5
    } else {
      commonDisplay = CATEGORY_DEFAULT_COMMON_MG[drug.category || ''] ?? 30
    }
  }

  const fmt = (v: number) => Number(v.toPrecision(3))
  return {
    unit,
    light: fmt(commonDisplay * 0.5),
    common: fmt(commonDisplay),
    strong: fmt(commonDisplay * 1.75),
    danger: fmt(commonDisplay * 2.5),
    estimated: true,
  }
}

/**
 * Evaluate a dose amount (in the tier's display unit) against the 4-tier thresholds.
 * Dot scaling rule:
 *  - light: 1 dot
 *  - common: 2 dots
 *  - strong: 3 dots
 *  - danger: 4 dots (at 1× danger), 8 dots (at 2× danger), scaling linearly above danger!
 */
export function evaluateDoseSeverity(
  doseInTierUnit: number,
  tiers: DosageTiers,
): DoseSeverityEvaluation {
  const amt = Math.max(0, Number.isFinite(doseInTierUnit) ? doseInTierUnit : 0)
  const dangerRatio = tiers.danger > 0 ? amt / tiers.danger : 0

  if (amt >= tiers.danger) {
    const dots = Math.max(4, Math.round(dangerRatio * 4))
    return {
      tier: 'danger',
      dots,
      dangerRatio,
      color: DOSE_TIER_COLORS.danger,
      tiers,
    }
  }
  if (amt >= tiers.strong) {
    return {
      tier: 'strong',
      dots: 3,
      dangerRatio,
      color: DOSE_TIER_COLORS.strong,
      tiers,
    }
  }
  if (amt >= tiers.common) {
    return {
      tier: 'common',
      dots: 2,
      dangerRatio,
      color: DOSE_TIER_COLORS.common,
      tiers,
    }
  }
  return {
    tier: 'light',
    dots: 1,
    dangerRatio,
    color: DOSE_TIER_COLORS.light,
    tiers,
  }
}

// ─── 2. Harm-Reduction Drug-Drug Interaction (DDI) Matrix ─────────

export type DdiSeverity = 'danger' | 'unsafe' | 'caution' | 'synergy' | 'low_risk'

export type DdiClassId =
  | 'opioid'
  | 'benzodiazepine'
  | 'alcohol_ghb'
  | 'dxm'
  | 'dissociative'
  | 'stimulant'
  | 'mdma_empathogen'
  | 'psychedelic'
  | 'cannabis'
  | 'tramadol'
  | 'maoi'
  | 'ssri'
  | 'caffeine'
  | 'hrt_endocrine'

export interface DdiClassInfo {
  id: DdiClassId
  zh: string
  en: string
  examples: string
}

export interface DdiInteraction {
  a: DdiClassId
  b: DdiClassId
  severity: DdiSeverity
  zhSummary: string
  enSummary: string
}

export interface ActiveDdiWarning {
  id: string
  drugAId: string
  drugBId: string
  drugAName: string
  drugBName: string
  classA: DdiClassId
  classB: DdiClassId
  severity: DdiSeverity
  zhSummary: string
  enSummary: string
}

export const DDI_CLASSES: readonly DdiClassInfo[] = [
  { id: 'opioid', zh: '阿片类', en: 'Opioids', examples: '可待因 · 吗啡 · 羟考酮 · 美沙酮' },
  { id: 'benzodiazepine', zh: '苯二氮䓬 / 镇静助眠', en: 'Benzodiazepines / Z-drugs', examples: '阿普唑仑 · 地西泮 · 奥沙西泮 · 唑吡坦' },
  { id: 'alcohol_ghb', zh: '酒精 / GHB / 中枢抑制剂', en: 'Alcohol / GHB / Depressants', examples: '乙醇 · GHB · GBL · 普瑞巴林' },
  { id: 'dxm', zh: '右美沙芬 (DXM)', en: 'DXM', examples: '右美沙芬（具强血清素再摄取抑制）' },
  { id: 'dissociative', zh: '其他解离剂', en: 'Dissociatives', examples: '氯胺酮 · 3-MeO-PCP · 笑气' },
  { id: 'stimulant', zh: '兴奋剂', en: 'Stimulants', examples: '苯丙胺 · 哌甲酯 · 可卡因 · 莫达非尼' },
  { id: 'mdma_empathogen', zh: 'MDMA / 共情剂', en: 'MDMA / Empathogens', examples: 'MDMA · MDA · 4-FA · Methylone' },
  { id: 'psychedelic', zh: '致幻剂', en: 'Psychedelics', examples: 'LSD · 蘑菇 · DMT · 2C-B · 麦司卡林' },
  { id: 'cannabis', zh: '大麻类', en: 'Cannabis', examples: 'THC · 大麻提取物' },
  { id: 'tramadol', zh: '曲马多', en: 'Tramadol', examples: '曲马多（阿片 + SNRI 降癫痫阈值）' },
  { id: 'maoi', zh: '单胺氧化酶抑制剂 (MAOI)', en: 'MAOIs', examples: '司来吉兰 · 吗氯贝胺 · 骆驼蓬碱' },
  { id: 'ssri', zh: 'SSRI / 血清素能抗抑郁药', en: 'SSRIs / SNRIs', examples: '氟西汀 · 舍曲林 · 文拉法辛' },
  { id: 'caffeine', zh: '咖啡因', en: 'Caffeine', examples: '咖啡因 · 能量饮料' },
  { id: 'hrt_endocrine', zh: 'HRT / 内分泌激素', en: 'HRT / Endocrine', examples: '雌二醇 · 睾酮 · 醋酸环丙孕酮 · 螺内酯' },
]

export const DDI_INTERACTIONS: readonly DdiInteraction[] = [
  // Deadly / Danger
  {
    a: 'opioid', b: 'benzodiazepine', severity: 'danger',
    zhSummary: '严重协同抑制呼吸中枢，极易导致意识丧失与致命性呼吸暂停。',
    enSummary: 'Severe synergistic respiratory depression; high risk of fatal overdose and coma.',
  },
  {
    a: 'opioid', b: 'alcohol_ghb', severity: 'danger',
    zhSummary: '中枢与呼吸抑制剧烈叠加，呕吐误吸与呼吸骤停风险极高。',
    enSummary: 'Compounding CNS and respiratory depression; high risk of aspiration and fatal respiratory arrest.',
  },
  {
    a: 'benzodiazepine', b: 'alcohol_ghb', severity: 'danger',
    zhSummary: 'GABA 能抑制叠加可引发断片、呼吸抑制与不可预测昏迷。',
    enSummary: 'Synergistic GABAergic sedation leading to blackouts, respiratory depression, and coma.',
  },
  {
    a: 'opioid', b: 'dxm', severity: 'danger',
    zhSummary: '呼吸抑制叠加，且部分阿片类与 DXM 合用存在血清素综合征与心律风险。',
    enSummary: 'Compounding CNS/respiratory depression plus serotonergic risk with certain opioids.',
  },
  {
    a: 'dxm', b: 'mdma_empathogen', severity: 'danger',
    zhSummary: '极高风险诱发致命性血清素综合征（高热、肌阵挛、高血压危象）。',
    enSummary: 'High risk of life-threatening serotonin syndrome (hyperthermia, clonus, hypertensive crisis).',
  },
  {
    a: 'dxm', b: 'maoi', severity: 'danger',
    zhSummary: '禁忌联用：可能迅速诱发致命性血清素综合征与高血压危象。',
    enSummary: 'Contraindicated: high risk of fatal serotonin syndrome and hypertensive crisis.',
  },
  {
    a: 'dxm', b: 'ssri', severity: 'danger',
    zhSummary: '双重血清素再摄取抑制且 CYP2D6 代谢受阻，极易诱发血清素综合征。',
    enSummary: 'Dual serotonin reuptake inhibition plus CYP2D6 blockade; high risk of serotonin syndrome.',
  },
  {
    a: 'dxm', b: 'tramadol', severity: 'danger',
    zhSummary: '同时增加血清素综合征与癫痫发作风险，属于高危禁忌组合。',
    enSummary: 'Severe risk of both serotonin syndrome and lowered seizure threshold.',
  },
  {
    a: 'mdma_empathogen', b: 'maoi', severity: 'danger',
    zhSummary: '禁忌联用：可引起致命性血清素风暴与极度高热。',
    enSummary: 'Contraindicated: severe risk of fatal serotonin toxicity and hyperthermia.',
  },
  {
    a: 'stimulant', b: 'maoi', severity: 'danger',
    zhSummary: '儿茶酚胺剧烈蓄积，易诱发高血压危象、脑出血与心律失常。',
    enSummary: 'Dangerous catecholamine buildup causing hypertensive crisis and arrhythmia.',
  },
  {
    a: 'tramadol', b: 'maoi', severity: 'danger',
    zhSummary: '高危诱发血清素综合征与癫痫大发作。',
    enSummary: 'High risk of serotonin syndrome and generalized seizures.',
  },
  {
    a: 'tramadol', b: 'benzodiazepine', severity: 'danger',
    zhSummary: '曲马多的阿片活性与苯二氮䓬叠加引发呼吸抑制与昏迷。',
    enSummary: 'Compounding CNS and respiratory depression from opioid + benzodiazepine synergy.',
  },
  {
    a: 'tramadol', b: 'alcohol_ghb', severity: 'danger',
    zhSummary: '呼吸抑制叠加并显著增加意识丧失及抽搐风险。',
    enSummary: 'Severe respiratory depression and increased risk of unconsciousness or seizures.',
  },
  {
    a: 'tramadol', b: 'stimulant', severity: 'danger',
    zhSummary: '二者均显著降低癫痫阈值，合用极易引发惊厥与心血管过载。',
    enSummary: 'Both lower seizure threshold; combined use sharply elevates seizure and cardiac risk.',
  },
  {
    a: 'tramadol', b: 'mdma_empathogen', severity: 'danger',
    zhSummary: '同时触发血清素毒性与癫痫发作风险。',
    enSummary: 'High risk of serotonin syndrome and seizures.',
  },
  {
    a: 'tramadol', b: 'ssri', severity: 'danger',
    zhSummary: '血清素能叠加并降低癫痫阈值，应严格避免。',
    enSummary: 'Serotonergic overload and increased seizure risk.',
  },
  {
    a: 'opioid', b: 'dissociative', severity: 'danger',
    zhSummary: '严重镇静与呼吸抑制叠加，高剂量解离时误吸风险极高。',
    enSummary: 'High risk of respiratory depression and vomiting/aspiration while immobilized.',
  },
  {
    a: 'alcohol_ghb', b: 'dissociative', severity: 'danger',
    zhSummary: '共济失调、剧烈呕吐与意识丧失叠加，存在窒息风险。',
    enSummary: 'Severe ataxia, nausea, vomiting, and loss of consciousness with aspiration danger.',
  },

  // Unsafe
  {
    a: 'dxm', b: 'alcohol_ghb', severity: 'unsafe',
    zhSummary: '加重中枢抑制、呼吸减慢与剧烈恶心呕吐，存在误吸危险。',
    enSummary: 'Increased CNS/respiratory depression and heavy nausea/vomiting with aspiration risk.',
  },
  {
    a: 'dxm', b: 'benzodiazepine', severity: 'unsafe',
    zhSummary: '镇静与呼吸抑制叠加，可能引起意识模糊和低通气。',
    enSummary: 'Compounding sedation and respiratory depression.',
  },
  {
    a: 'dxm', b: 'stimulant', severity: 'unsafe',
    zhSummary: '心率与血压显著飙升，增加焦虑、恐慌与心血管负担。',
    enSummary: 'Marked tachycardia, hypertension, and cardiovascular strain.',
  },
  {
    a: 'opioid', b: 'stimulant', severity: 'unsafe',
    zhSummary: '兴奋剂掩盖阿片镇静易导致过量补服，待兴奋剂消退后突发呼吸抑制。',
    enSummary: 'Stimulant masks opioid sedation, increasing overdose risk once the stimulant wears off.',
  },
  {
    a: 'tramadol', b: 'psychedelic', severity: 'unsafe',
    zhSummary: '曲马多显著降低癫痫阈值，与致幻剂合用存在抽搐和谵妄风险。',
    enSummary: 'Tramadol lowers seizure threshold and may precipitate seizures with psychedelics.',
  },
  {
    a: 'alcohol_ghb', b: 'stimulant', severity: 'unsafe',
    zhSummary: '兴奋剂掩盖醉酒感易致过量饮酒；可卡因与乙醇可生成高心脏毒性的古柯乙烯。',
    enSummary: 'Masks intoxication leading to over-drinking; cocaine + alcohol forms cardiotoxic cocaethylene.',
  },
  {
    a: 'stimulant', b: 'mdma_empathogen', severity: 'unsafe',
    zhSummary: '叠加交感兴奋，显著升高体温、心率与神经毒性风险。',
    enSummary: 'Compounding hyperthermia, tachycardia, and neurotoxicity risk.',
  },
  {
    a: 'benzodiazepine', b: 'dissociative', severity: 'unsafe',
    zhSummary: '双重镇静易造成深度意识丧失、记忆缺失与气道保护减弱。',
    enSummary: 'Increased sedation, amnesia, and impaired airway protection.',
  },

  // Caution
  {
    a: 'psychedelic', b: 'cannabis', severity: 'caution',
    zhSummary: '大麻可不可预测地剧烈放大致幻强度，易诱发焦虑、思维循环与惊恐。',
    enSummary: 'Unpredictably intensifies psychedelic effects; frequent trigger for anxiety or thought loops.',
  },
  {
    a: 'psychedelic', b: 'stimulant', severity: 'caution',
    zhSummary: '易引发心悸、紧张、偏执与思维循环。',
    enSummary: 'Increases risk of tachycardia, anxiety, paranoia, and thought loops.',
  },
  {
    a: 'mdma_empathogen', b: 'alcohol_ghb', severity: 'caution',
    zhSummary: '加重脱水、体温调节紊乱与肝脏负担，且削弱体验清晰度。',
    enSummary: 'Worsens dehydration, thermoregulation stress, and liver load.',
  },
  {
    a: 'mdma_empathogen', b: 'ssri', severity: 'caution',
    zhSummary: 'SSRI 会大幅钝化 MDMA 效应，切勿因此盲目加量以免引发毒性。',
    enSummary: 'SSRIs strongly blunt MDMA effects; do not escalate dose to compensate.',
  },
  {
    a: 'stimulant', b: 'caffeine', severity: 'caution',
    zhSummary: '叠加交感刺激，增加心悸、手抖、血压升高与焦虑失眠。',
    enSummary: 'Additive sympathetic stimulation causing palpitations, jitters, and anxiety.',
  },
  {
    a: 'dxm', b: 'dissociative', severity: 'caution',
    zhSummary: '解离强度剧烈叠加，易出现时间感丧失、运动障碍与定向迷失。',
    enSummary: 'Intense potentiation of dissociation, motor impairment, and disorientation.',
  },
  {
    a: 'hrt_endocrine', b: 'alcohol_ghb', severity: 'caution',
    zhSummary: '长期或过量饮酒增加口服雌激素/抗雄药物的肝脏首过代谢负担。',
    enSummary: 'Heavy alcohol increases hepatic workload alongside oral estrogens or antiandrogens.',
  },
  {
    a: 'hrt_endocrine', b: 'stimulant', severity: 'caution',
    zhSummary: '注意心率血压变化；大剂量口服雌激素合并血管收缩/吸烟因素需留意血栓风险。',
    enSummary: 'Monitor blood pressure and heart rate; watch thrombotic risk factors with oral estrogen.',
  },

  // Synergy / Low Risk
  {
    a: 'psychedelic', b: 'mdma_empathogen', severity: 'synergy',
    zhSummary: '强烈协同增效（Candy/Hippie Flip），建议将双方剂量均降至常规以下并注意补水降温。',
    enSummary: 'Strong synergy; reduce both doses below standalone levels and monitor hydration/temperature.',
  },
  {
    a: 'psychedelic', b: 'dissociative', severity: 'synergy',
    zhSummary: '高度协同并显著改变空间与自我感知，注意环境安全与低剂量起始。',
    enSummary: 'Strong synergy altering perception and motor control; start low in a safe setting.',
  },
  {
    a: 'cannabis', b: 'dissociative', severity: 'synergy',
    zhSummary: '放大解离与晕眩感，低耐受者需防范心慌与恶心。',
    enSummary: 'Potentiates dissociation and dizziness; watch for anxiety or nausea.',
  },
  {
    a: 'psychedelic', b: 'benzodiazepine', severity: 'low_risk',
    zhSummary: '苯二氮䓬会显著减弱致幻与焦虑（临床常用于急性镇静），避免高剂量叠加。',
    enSummary: 'Benzodiazepines markedly dampen psychedelic intensity and anxiety.',
  },
]

const SPECIFIC_DRUG_CLASS: Record<string, DdiClassId> = {
  journal_dextromethorphan: 'dxm',
  journal_tramadol: 'tramadol',
  journal_caffeine: 'caffeine',
  journal_alcohol: 'alcohol_ghb',
  journal_ghb: 'alcohol_ghb',
  journal_gbl: 'alcohol_ghb',
  journal_pregabalin: 'alcohol_ghb',
  journal_diphenhydramine: 'alcohol_ghb',
  journal_mdma: 'mdma_empathogen',
  journal_mda: 'mdma_empathogen',
  journal_4_fa: 'mdma_empathogen',
  journal_methylone: 'mdma_empathogen',
  journal_cannabis: 'cannabis',
  journal_ab_fubinaca: 'cannabis',
  journal_alprazolam: 'benzodiazepine',
  journal_clonazepam: 'benzodiazepine',
  journal_clonazolam: 'benzodiazepine',
  journal_diazepam: 'benzodiazepine',
  journal_lorazepam: 'benzodiazepine',
  journal_oxazepam: 'benzodiazepine',
  journal_zolpidem: 'benzodiazepine',
  journal_zopiclone: 'benzodiazepine',
}

export function classifyDrugDdiGroup(drug: DrugRecord | null | undefined): DdiClassId | null {
  if (!drug) return null
  if (drug.source === 'hrt' || drug.category === 'Endocrine') return 'hrt_endocrine'
  if (SPECIFIC_DRUG_CLASS[drug.drug_id]) return SPECIFIC_DRUG_CLASS[drug.drug_id]!

  const blob = [drug.drug_id, drug.name, drug.zh_name || '', ...(drug.aliases ?? []), ...(drug.tags ?? [])]
    .join(' ')
    .toLowerCase()

  if (/\bdxm\b|dextromethorphan|右美沙芬/.test(blob)) return 'dxm'
  if (/tramadol|曲马多|曲馬多/.test(blob)) return 'tramadol'
  if (/caffeine|咖啡因/.test(blob)) return 'caffeine'
  if (/maoi|selegiline|moclobemide|harmine|harmaline|单胺氧化酶/.test(blob)) return 'maoi'
  if (/ssri|snri|fluoxetine|sertraline|escitalopram|paroxetine|venlafaxine|氟西汀|舍曲林|帕罗西汀|文拉法辛/.test(blob)) return 'ssri'
  if (/zolam|zepam|zolpidem|zopiclone|benzo|唑仑|唑侖|西泮|佐沛眠|佐匹克隆/.test(blob)) return 'benzodiazepine'
  if (/alcohol|ethanol|ghb|gbl|pregabalin|gabapentin|酒精|乙醇|普瑞巴林/.test(blob)) return 'alcohol_ghb'
  if (/mdma|mda|methylone|4-fa|empathogen|摇头丸/.test(blob)) return 'mdma_empathogen'
  if (/cannabis|thc|cbd|fubinaca|大麻/.test(blob)) return 'cannabis'

  switch (drug.category) {
    case 'Opioid': return 'opioid'
    case 'Dissociative': return 'dissociative'
    case 'Stimulant': return 'stimulant'
    case 'Empathogen': return 'mdma_empathogen'
    case 'Psychedelic': return 'psychedelic'
    case 'Cannabinoid': return 'cannabis'
    case 'Depressant': return 'alcohol_ghb'
    default: return null
  }
}

export function lookupClassInteraction(a: DdiClassId, b: DdiClassId): DdiInteraction | null {
  if (a === b) return null
  return DDI_INTERACTIONS.find(item => (item.a === a && item.b === b) || (item.a === b && item.b === a)) ?? null
}

const SEVERITY_RANK: Record<DdiSeverity, number> = {
  danger: 4,
  unsafe: 3,
  caution: 2,
  synergy: 1,
  low_risk: 0,
}

/**
 * Evaluate active DDI warnings across substances dosed within `windowHours` (default 24h) of `nowH`.
 */
export function evaluateActiveInteractions(
  doses: readonly DoseRecord[],
  getDrug: (drugId: string) => DrugRecord | undefined,
  nowH = Date.now() / 3_600_000,
  windowHours = 24,
): ActiveDdiWarning[] {
  const activeDrugMap = new Map<string, { drug: DrugRecord; ddiClass: DdiClassId }>()
  for (const d of doses) {
    if (Math.abs(nowH - d.timestamp) > windowHours) continue
    if (activeDrugMap.has(d.drug_id)) continue
    const drug = getDrug(d.drug_id)
    if (!drug) continue
    const ddiClass = classifyDrugDdiGroup(drug)
    if (!ddiClass) continue
    activeDrugMap.set(d.drug_id, { drug, ddiClass })
  }

  const list = Array.from(activeDrugMap.values())
  const warnings: ActiveDdiWarning[] = []
  const seenPairs = new Set<string>()

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const itemA = list[i]!
      const itemB = list[j]!
      const hit = lookupClassInteraction(itemA.ddiClass, itemB.ddiClass)
      if (!hit || hit.severity === 'low_risk') continue
      const pairKey = [itemA.drug.drug_id, itemB.drug.drug_id].sort().join('::')
      if (seenPairs.has(pairKey)) continue
      seenPairs.add(pairKey)
      warnings.push({
        id: pairKey,
        drugAId: itemA.drug.drug_id,
        drugBId: itemB.drug.drug_id,
        drugAName: itemA.drug.zh_name || itemA.drug.name,
        drugBName: itemB.drug.zh_name || itemB.drug.name,
        classA: itemA.ddiClass,
        classB: itemB.ddiClass,
        severity: hit.severity,
        zhSummary: hit.zhSummary,
        enSummary: hit.enSummary,
      })
    }
  }

  return warnings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])
}
