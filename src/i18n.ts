import { ref, computed } from 'vue'
import type { IconName } from '@mizauka/valance-ui-vue'

export type SiteLang = 'zh-CN' | 'en'

const STORAGE_KEY = 'valence-site-lang'

function detectInitialLang(): SiteLang {
  if (typeof window === 'undefined') return 'zh-CN'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh-CN' || saved === 'en') return saved
    const nav = ((navigator.languages && navigator.languages[0]) || navigator.language || 'zh-CN').toLowerCase()
    return nav.startsWith('zh') ? 'zh-CN' : 'en'
  } catch {
    return 'zh-CN'
  }
}

export const currentLang = ref<SiteLang>(detectInitialLang())

export function toggleSiteLang(): void {
  currentLang.value = currentLang.value === 'zh-CN' ? 'en' : 'zh-CN'
  try {
    localStorage.setItem(STORAGE_KEY, currentLang.value)
    document.documentElement.lang = currentLang.value
  } catch {}
}

export interface FeatureItem {
  icon: IconName
  badge: string
  title: string
  desc: string
  highlights: string[]
}

export interface PlatformItem {
  id: string
  icon: IconName
  name: string
  status: string
  statusTone: 'success' | 'info' | 'warning'
  arch: string
  desc: string
  ctaLabel: string
  href: string
}

export interface RepoItem {
  name: string
  packageName: string
  license: string
  role: string
  desc: string
  href: string
}

export const LINKS = {
  webApp: 'https://mizauka.github.io/ValenceClient/',
  releases: 'https://github.com/Mizauka/ValenceClient/releases',
  clientRepo: 'https://github.com/Mizauka/ValenceClient',
  pkpdRepo: 'https://github.com/Mizauka/ValencePKPD',
  uiFlutterRepo: 'https://github.com/Mizauka/ValanceUIFlutter',
  uiVueRepo: 'https://github.com/Mizauka/ValanceUI',
  uiVueNpm: 'https://www.npmjs.com/package/@mizauka/valance-ui-vue',
  dataRepo: 'https://github.com/Mizauka/ValenceDrugDataList',
  legacyArchive: 'https://github.com/Mizauka/The-Valence-Project/tree/legacy-vue-app',
} as const

const COPY = {
  'zh-CN': {
    nav: {
      features: '核心能力',
      design: '设计系统',
      platforms: '多端获取',
      privacy: '隐私加密',
      ecosystem: '开源架构',
      launchWeb: '打开 Web 版',
    },
    migration: {
      title: 'Vue 网页版已停止维护，Valance 现全面转向 Flutter 跨平台',
      body: '本站点现为 Valance 官方产品介绍页。原 Vue 药历网页版完整代码已永久归档至 legacy-vue-app 分支；新版本已在 Windows、Android、iOS 与 Web（Wasm + 加密 IndexedDB）同步发布。',
      webBtn: '前往 Flutter Web 版',
      archiveBtn: '查看旧版归档',
    },
    hero: {
      eyebrow: '离线优先 · 药代动力学 / 药效动力学工作台',
      version: '客户端 v3.0.0-alpha.7',
      titleLine1: '把血药浓度曲线与真实感受，',
      titleLine2: '放在同一条离线时间轴上。',
      subtitle:
        '面向 HRT 与精神活性物质的离线自我观察工作台：模拟多室药代动力学曲线、用真实化验值后验校准、追踪受体耐受与相互作用，并将每一刻主观感受与体内状态并置记录。安装后默认空库、不内置任何药物数据；标准药物库由你主动导入，其中 journal（精神活性）数据集默认关闭、须 opt-in 启用。无账号、无统计、无服务器。',
      ctaWeb: '立即打开 Web 版（Wasm）',
      ctaDownload: '下载多端客户端',
      ctaSource: 'GitHub 源码',
      metrics: [
        { value: '588', label: '可选药物库物质（默认空库）' },
        { value: '414', label: '循证相互作用规则' },
        { value: '4 端', label: 'Win / Android / iOS / Web' },
        { value: '0', label: '云端服务器与埋点' },
      ],
    },
    preview: {
      demoTag: '交互式合成演示 · 非真实用药数据',
      tabs: {
        pk: '血药浓度 PK',
        tolerance: '受体耐受',
        feelings: '感受四象限',
      },
      pk: {
        seriesA: '示例酯类 A · 双相储库',
        seriesB: '示例口服 B · 一室 Bateman',
        doseLabel: '相对剂量倍率',
        calToggle: 'OU–Kalman 血检校准与 68% / 95% 置信带',
        labAnchor: '实测化验锚点',
        now: '此刻',
        peakLabel: '模拟峰值',
        troughLabel: '谷值参考',
        ciLabel: '校准状态',
        ciOn: '已对齐锚点 · ±12%',
        ciOff: '群体先验模型',
      },
      tolerance: {
        caption: '受体下调 ODE：dR/dt = kRec·(1 − R) − kDown·S·R',
        window7: '7 天',
        window30: '30 天',
        window60: '60 天',
        seriesA: '通路 A 耐受度 1 − R(t)',
        seriesB: '通路 B 恢复曲线',
        now: '现在',
        recoveryHint: '连续周期内自动估算下调峰值与半衰期回落窗口',
      },
      feelings: {
        caption: '直接在下方四象限点击打点或划圈，实时体验效价 × 唤醒 × 离散度记录',
        reset: '清空画布',
        topLeft: '焦虑 · 烦躁',
        topRight: '兴奋 · 愉悦',
        bottomLeft: '低落 · 疲惫',
        bottomRight: '平静 · 松弛',
        valence: '效价 V',
        arousal: '唤醒 A',
        spread: '离散度',
        hint: '保存时将自动冻结一份当时的 PK/PD 药理快照',
      },
    },
    features: {
      eyebrow: 'CAPABILITIES',
      title: '从动力学建模到主观感受关联的完整链路',
      subtitle: '纯本地确定性计算，不依赖云端 API，每条数据与规则均有来源可追溯。',
      items: [
        {
          icon: 'curve',
          badge: 'SIMULATE',
          title: '多室药代动力学模拟',
          desc: '内置一室 Bateman 吸收、精确二室特征根与三室双相储库级联（含全部重根极限保护），支持口服、舌下四档、经皮凝胶三部位、贴片零阶释放、肌注油剂、静推与 Widmark 酒精消除。',
          highlights: ['酯/盐分子量当量换算', '异速体重缩放', '事件预编译 · 多年历史单次重算'],
        },
        {
          icon: 'biotech',
          badge: 'CALIBRATE',
          title: '真实化验值后验校准',
          desc: '支持比率校准与带 RTS 反向平滑的 OU–Kalman 状态空间模型，在模拟曲线上实时叠加 68% / 95% 置信区间带，并将实测血检锚点沿物质族自动共享。',
          highlights: ['OU–Kalman + RTS 反向平滑', '68% / 95% 置信区间带', '同族酯类参数联动校准'],
        },
        {
          icon: 'warning',
          badge: 'UNDERSTAND',
          title: '相互作用、剂量负荷与耐受',
          desc: '覆盖 46 个物质类别与 414 条相互作用规则（258 条主动告警）（每条附 sources 与 reviewed_at），结合轻/常用/强/危险剂量分级、24 小时累计负荷拦截与受体下调耐受 ODE 曲线。',
          highlights: ['按启用分类动态过滤 DDI', '24h 累计负荷高危拦截', '靶点占有率与耐受时间轴'],
        },
        {
          icon: 'sparkles',
          badge: 'FEELINGS',
          title: '感受四象限与本地洞察',
          desc: '通过效价 / 唤醒 / 离散度与情境标签记录此刻状态，保存时冻结当时的体内药理快照；本地确定性引擎内置 31 条规则分析阶段情绪偏移，并可一键复制隐私脱敏周报 Prompt。',
          highlights: ['点击/划圈四象限输入', '31 条本地规则 · 零联网', '脱敏 Markdown 周报手动复制'],
        },
        {
          icon: 'lock',
          badge: 'PRIVACY',
          title: '全库加密离线保险库',
          desc: '全部用户记录存入 Drift + SQLite3MultipleCiphers 全库加密数据库（Web 端基于 sqlite3mc.wasm + IndexedDB），由系统安全存储或非导出 WebCrypto 256 位密钥保护，支持自定义应用口令锁。',
          highlights: ['SQLite3MultipleCiphers 全库加密', 'OS Keychain / 非导出 WebCrypto', '可选应用口令锁 + 后台模糊'],
        },
        {
          icon: 'layout',
          badge: 'WORKBENCH',
          title: '三档响应式扁平几何界面',
          desc: '桌面三栏工作台、平板 1–2 / 2–3 共享比例双栏、手机挤压式侧边栏 + 悬浮/贴边手势底栏与可拖拽停靠面板；支持中繁英日四语、6 套预设、莫奈对位取色与 OLED 纯黑模式。',
          highlights: ['零阴影纯几何轮廓体系', '弹簧物理与手势微跟随', 'zh-CN / zh-TW / en / ja'],
        },
      ] satisfies FeatureItem[],
    },
    design: {
      eyebrow: 'VALANCE DESIGN SYSTEM',
      title: '现场体验 Valance 扁平几何与莫奈取色引擎',
      subtitle:
        '本介绍页直接由开源 npm 包 @mizauka/valance-ui-vue 驱动。点击下方配色、表面模式与明暗按钮，即刻感受整站实时切换与圆形扩散过渡。',
      themeLabel: '明暗主题',
      surfaceLabel: '背景表面',
      paletteLabel: '内置调色板（6 预设 + 精选 Pride）',
      surfaces: {
        monet: 'Monet 米白/岩灰',
        simple: 'Simple 极简',
        oled: 'OLED 纯黑',
      },
      themes: {
        light: '浅色',
        dark: '深色',
        system: '跟随系统',
      },
      swapAccent: '主副色对调',
      uiDocsBtn: '查看 @mizauka/valance-ui-vue (npm)',
      uiDemoBtn: '打开组件库演示站',
    },
    platforms: {
      eyebrow: 'MULTI-PLATFORM',
      title: '一套核心引擎，四端一致运行',
      subtitle: '所有构建均由 GitHub Actions 自动产出，Web 版可直接免安装体验，桌面与移动端可在 Releases 获取。',
      items: [
        {
          id: 'web',
          icon: 'globe',
          name: 'Web（Wasm + JS）',
          status: '在线即用',
          statusTone: 'success',
          arch: 'GitHub Pages · sqlite3mc.wasm',
          desc: '使用 Flutter --wasm 编译并带 CanvasKit JS 自动回退，基于 IndexedDB + WebCrypto 非导出密钥实现本地全库加密，支持浏览器导入/导出备份。',
          ctaLabel: '立即打开 Web 版',
          href: LINKS.webApp,
        },
        {
          id: 'windows',
          icon: 'monitor',
          name: 'Windows 10 / 11',
          status: '已发布',
          statusTone: 'success',
          arch: 'x64 · 原生 DWM + 系统托盘',
          desc: 'Flutter 自绘标题栏与原生窗口外壳，支持驻留系统托盘的 15 分钟补发窗口周期提醒、本地文件夹双向同步与最小 375 × 667 贴靠视图。',
          ctaLabel: '下载 Windows 版',
          href: LINKS.releases,
        },
        {
          id: 'android',
          icon: 'smartphone',
          name: 'Android',
          status: '已发布',
          statusTone: 'success',
          arch: 'arm64-v8a / x86_64 APK',
          desc: '完整适配全面屏安全区、预测性返回手势、软键盘避让、后台隐私模糊以及本地周期用药推送提醒。',
          ctaLabel: '下载 Android APK',
          href: LINKS.releases,
        },
        {
          id: 'ios',
          icon: 'tablet',
          name: 'iOS / iPadOS',
          status: '侧载测试',
          statusTone: 'warning',
          arch: 'Unsigned IPA · macOS CI',
          desc: '由 GitHub Actions macOS Runner 自动产出的未签名 IPA 测试包，可供自签/侧载体验完整原生手势与分栏布局（暂未上架 App Store）。',
          ctaLabel: '获取测试 IPA',
          href: LINKS.releases,
        },
      ] satisfies PlatformItem[],
    },
    privacy: {
      eyebrow: 'PRIVACY BY DESIGN',
      title: '你的药历与感受，永远只属于你的设备',
      subtitle: '不设账号体系、不接入第三方统计 SDK、不向任何远程服务器上传数据。网络请求只发生在你主动操作时：点击外部链接，或主动从仓库链接 / ZIP / JSON 导入药物库。',
      cards: [
        {
          icon: 'lock',
          title: 'SQLite3MultipleCiphers 全库加密',
          body: '记录、化验、计划与感受不再以明文 JSON 落盘，所有敏感表与偏好均由 256 位随机主密钥加密存储。',
        },
        {
          icon: 'check-circle',
          title: '本地契约测试与确定性洞察',
          body: '588 条物质记录在 CI 中逐条通过引擎强校验；31 条洞察规则完全在本地确定性运算，绝不偷偷调用云端大模型。',
        },
        {
          icon: 'download',
          title: '完全由你掌控的备份迁移',
          body: '支持版本化数据信封导入/导出与修复报告，桌面端可选定本机任意目录做文件夹同步，数据主权 100% 归你。',
        },
      ],
    },
    ecosystem: {
      eyebrow: 'OPEN-SOURCE ARCHITECTURE',
      title: '解耦的四仓开源架构',
      subtitle: '药理算法、数据集、跨端设计系统与应用本体清晰解耦，全部代码公开可审计。',
      repos: [
        {
          name: 'ValenceClient',
          packageName: 'valence_app',
          license: 'GPL-3.0',
          role: '跨平台应用本体',
          desc: 'Windows / Android / iOS / Web 四端应用外壳、加密存储层、提醒服务、工作台状态与本地洞察。',
          href: LINKS.clientRepo,
        },
        {
          name: 'ValencePKPD',
          packageName: 'valence_pkpd',
          license: 'GPL-3.0',
          role: '纯 Dart PK/PD 核心引擎',
          desc: '零 Flutter 依赖的纯 Dart 药代/药效仿真、OU–Kalman 校准、DDI 规则与受体耐受 ODE 引擎，可独立用于 CLI 或 Isolate。',
          href: LINKS.pkpdRepo,
        },
        {
          name: 'ValenceDrugDataList',
          packageName: 'valence_drug_data_list',
          license: '代码 MIT / 数据 CC BY-SA 4.0',
          role: '588 种物质可选药物库',
          desc: '客户端默认空库、不内置数据；本库由用户主动导入。覆盖 HRT 与常规处方/非处方药，journal 精神活性数据集默认关闭、须 opt-in 启用；每条均经过 CI 契约测试严格校验。',
          href: LINKS.dataRepo,
        },
        {
          name: 'ValanceUIFlutter & ValanceUI',
          packageName: 'valance_ui · @mizauka/valance-ui-vue',
          license: 'MIT',
          role: '跨端扁平几何设计系统',
          desc: 'Flutter 与 Vue 3 双实现设计系统（本介绍页即采用 npm 包 @mizauka/valance-ui-vue 构建），包含弹簧物理、M3E 图形与取色引擎。',
          href: LINKS.uiVueRepo,
        },
      ] satisfies RepoItem[],
    },
    disclaimer: {
      title: '减害与医疗免责声明',
      body: 'Valance 是面向自我观察与减害的开源工具，不是医疗器械，也不构成任何医疗建议。药代与药效模型是对公开文献参数的简化近似，个体代谢与生理差异极大。请勿依据应用中的模拟曲线自行决定、增减或调整用药剂量；任何医疗决策请务必咨询具备资质的临床医生。',
    },
    footer: {
      creditsTitle: '模型与资料致谢',
      creditsText:
        '参考与致谢：Oyama’s HRT Tracker · HRT-Recorder · Transmtf-HRT-Tracker · hrt.mahiro.uk · Oyama Journal · Transfeminine Science · PsychonautWiki · TripSit · Wikipedia / Wikidata。本项目与上述项目无隶属关系。',
      legacyLabel: '原 Vue 网页版归档 (legacy-vue-app)',
      builtWith: 'Built with @mizauka/valance-ui-vue',
      siteMeta: '本介绍站 v2.0.0 · 站点代码 GPL-3.0（各仓库许可见上方卡片）',
    },
  },
  en: {
    nav: {
      features: 'Features',
      design: 'Design System',
      platforms: 'Downloads',
      privacy: 'Privacy',
      ecosystem: 'Architecture',
      launchWeb: 'Launch Web App',
    },
    migration: {
      title: 'The legacy Vue web app has been retired — Valance now ships on Flutter',
      body: 'This site is now the official showcase for Valance. The final Vue web app remains archived on the legacy-vue-app branch and tag; active development continues across Windows, Android, iOS, and Web (Wasm + encrypted IndexedDB).',
      webBtn: 'Open Flutter Web App',
      archiveBtn: 'Legacy Vue Archive',
    },
    hero: {
      eyebrow: 'OFFLINE-FIRST PK/PD WORKBENCH',
      version: 'Client v3.0.0-alpha.7',
      titleLine1: 'Simulated serum curves and how it actually felt,',
      titleLine2: 'aligned on one private offline timeline.',
      subtitle:
        'An offline-first pharmacokinetic & pharmacodynamic workbench for HRT and psychoactive substances: simulate multi-compartment curves, calibrate with real lab values, track tolerance and interactions, and log subjective feelings alongside active blood levels. Ships with an empty library by default — no drug data built in; you import the standard library yourself, and its journal (psychoactive) datasets stay off until you opt in. No account, no analytics, no server.',
      ctaWeb: 'Launch Web App (Wasm)',
      ctaDownload: 'Download Builds',
      ctaSource: 'GitHub Repository',
      metrics: [
        { value: '588', label: 'Optional-library substances (empty by default)' },
        { value: '414', label: 'Sourced DDI rules' },
        { value: '4', label: 'Win · Android · iOS · Web' },
        { value: '0', label: 'Servers or telemetry' },
      ],
    },
    preview: {
      demoTag: 'Interactive Synthetic Demo · Placeholder Data',
      tabs: {
        pk: 'PK Curves',
        tolerance: 'Tolerance ODE',
        feelings: 'Feelings Quadrant',
      },
      pk: {
        seriesA: 'Sample Ester A · Dual Depot',
        seriesB: 'Sample Oral B · 1-Comp Bateman',
        doseLabel: 'Synthetic Dose Scale',
        calToggle: 'OU–Kalman Lab Calibration + 68% / 95% CI Bands',
        labAnchor: 'Measured Lab Anchor',
        now: 'Now',
        peakLabel: 'Sim Peak',
        troughLabel: 'Trough Ref',
        ciLabel: 'Calibration',
        ciOn: 'Anchored · ±12%',
        ciOff: 'Population Prior',
      },
      tolerance: {
        caption: 'Receptor downregulation ODE: dR/dt = kRec·(1 − R) − kDown·S·R',
        window7: '7d',
        window30: '30d',
        window60: '60d',
        seriesA: 'Pathway A Tolerance 1 − R(t)',
        seriesB: 'Pathway B Recovery Curve',
        now: 'Now',
        recoveryHint: 'Estimates peak receptor downregulation and recovery half-life window on device',
      },
      feelings: {
        caption: 'Tap or draw a region on the live 4-quadrant canvas to test Valence × Arousal × Spread capture',
        reset: 'Clear Canvas',
        topLeft: 'Anxious · Tense',
        topRight: 'Excited · Joyful',
        bottomLeft: 'Low · Fatigued',
        bottomRight: 'Calm · Relaxed',
        valence: 'Valence V',
        arousal: 'Arousal A',
        spread: 'Spread',
        hint: 'Frozen against an active PK/PD snapshot at save time',
      },
    },
    features: {
      eyebrow: 'CAPABILITIES',
      title: 'From compartment kinetics to subjective correlation',
      subtitle: 'Deterministic local computation with zero cloud APIs and traceable sources for every rule.',
      items: [
        {
          icon: 'curve',
          badge: 'SIMULATE',
          title: 'Multi-Compartment PK Simulation',
          desc: 'One-compartment Bateman absorption, exact two-compartment eigenvalues, and a three-compartment depot cascade with confluent limits across oral, sublingual (4 hold tiers), gel (3 sites), zero-order patches, IM depots, IV bolus, and Widmark ethanol.',
          highlights: ['Ester / salt MW equivalence', 'Allometric body-weight scaling', 'Pre-compiled events · multi-year instant recalculation'],
        },
        {
          icon: 'biotech',
          badge: 'CALIBRATE',
          title: 'Posterior Lab Calibration',
          desc: 'Ratio calibration and an OU–Kalman state-space filter with RTS backward smoothing overlay 68% and 95% confidence bands anchored to your measured bloodwork and shared across each substance family.',
          highlights: ['OU–Kalman + RTS smoothing', '68% / 95% confidence bands', 'Substance-family propagation'],
        },
        {
          icon: 'warning',
          badge: 'UNDERSTAND',
          title: 'Interactions, Load & Tolerance',
          desc: '414 interaction rules across 46 substance classes (258 active alerts) — each carrying sources and reviewed_at — paired with dose-tier warnings, 24-hour cumulative dose guards, target occupancy, and receptor-tolerance ODE curves.',
          highlights: ['Opt-in category DDI filtering', '24h cumulative load guard', 'Receptor tolerance timeline'],
        },
        {
          icon: 'sparkles',
          badge: 'FEELINGS',
          title: 'Feelings Quadrant & Local Insights',
          desc: 'Capture valence, arousal, spread, and contextual tags frozen against a live PK snapshot. 31 deterministic local rules highlight phase-mood shifts, with a privacy-sanitized weekly Markdown prompt you can copy manually.',
          highlights: ['Tap / lasso 4-quadrant canvas', '31 deterministic local rules', 'Sanitized manual-copy prompt'],
        },
        {
          icon: 'lock',
          badge: 'PRIVACY',
          title: 'Full-Database Encrypted Vault',
          desc: 'All journals, labs, plans, and feelings live in a Drift + SQLite3MultipleCiphers encrypted vault (sqlite3mc.wasm + IndexedDB on Web), sealed by a 256-bit key in OS secure storage or non-extractable WebCrypto plus optional App Passphrase Lock.',
          highlights: ['SQLite3MultipleCiphers vault', 'OS Keychain / WebCrypto key', 'Passphrase lock + background blur'],
        },
        {
          icon: 'layout',
          badge: 'WORKBENCH',
          title: 'Responsive Flat-Geometric Chrome',
          desc: 'Desktop three-pane workbench, tablet dual split with shared ratio, and phone push-drawer + floating/flush dock sheet. Ships with 4 locales, 6 palettes, Monet seed harmony, 9 Pride themes, and OLED dark mode.',
          highlights: ['Zero-shadow geometric grammar', 'Unified spring physics gestures', 'zh-CN / zh-TW / en / ja'],
        },
      ] satisfies FeatureItem[],
    },
    design: {
      eyebrow: 'VALANCE DESIGN SYSTEM',
      title: 'Try the Valance Design System live right here',
      subtitle:
        'This showcase site itself runs on the published @mizauka/valance-ui-vue npm package. Switch palettes, surface modes, and light/dark themes below to see the entire site respond in real time.',
      themeLabel: 'Appearance',
      surfaceLabel: 'Surface Mode',
      paletteLabel: 'Built-in Palettes (6 Editorial + Selected Pride)',
      surfaces: {
        monet: 'Monet Paper / Slate',
        simple: 'Simple Neutral',
        oled: 'OLED Pure Black',
      },
      themes: {
        light: 'Light',
        dark: 'Dark',
        system: 'System',
      },
      swapAccent: 'Swap Accents',
      uiDocsBtn: 'View @mizauka/valance-ui-vue on npm',
      uiDemoBtn: 'Open Component Demo',
    },
    platforms: {
      eyebrow: 'MULTI-PLATFORM',
      title: 'One Dart engine, four platforms',
      subtitle: 'All builds are produced automatically by GitHub Actions. Try the Wasm Web build immediately or grab native releases on GitHub.',
      items: [
        {
          id: 'web',
          icon: 'globe',
          name: 'Web (Wasm + JS)',
          status: 'Live Now',
          statusTone: 'success',
          arch: 'GitHub Pages · sqlite3mc.wasm',
          desc: 'Compiled with Flutter --wasm (with CanvasKit JS fallback), encrypted IndexedDB via sqlite3mc.wasm + non-extractable WebCrypto keys, and browser backup import/export.',
          ctaLabel: 'Launch Web App',
          href: LINKS.webApp,
        },
        {
          id: 'windows',
          icon: 'monitor',
          name: 'Windows 10 / 11',
          status: 'Released',
          statusTone: 'success',
          arch: 'x64 · Native DWM + System Tray',
          desc: 'Flutter-drawn title bar with native DWM chrome, tray-resident schedule reminders with a 15-minute catch-up window, local folder sync, and compact 375 × 667 snapped support.',
          ctaLabel: 'Download Windows',
          href: LINKS.releases,
        },
        {
          id: 'android',
          icon: 'smartphone',
          name: 'Android',
          status: 'Released',
          statusTone: 'success',
          arch: 'arm64-v8a / x86_64 APK',
          desc: 'Edge-to-edge safe areas, predictive system back, smooth IME insets, background privacy blur, and native local plan reminders.',
          ctaLabel: 'Download APK',
          href: LINKS.releases,
        },
        {
          id: 'ios',
          icon: 'tablet',
          name: 'iOS / iPadOS',
          status: 'Test Builds',
          statusTone: 'warning',
          arch: 'Unsigned IPA · macOS CI',
          desc: 'Unsigned IPA artifacts built on GitHub Actions macOS runners for sideloading and testing native gestures and split layouts (not yet on the App Store).',
          ctaLabel: 'Get Test IPA',
          href: LINKS.releases,
        },
      ] satisfies PlatformItem[],
    },
    privacy: {
      eyebrow: 'PRIVACY BY DESIGN',
      title: 'Your health timeline stays strictly on your own device',
      subtitle: 'No sign-up, no analytics SDK, no telemetry, and no backend server. Network activity happens only on your explicit action: opening an external link, or importing a drug library from a repository link, ZIP, or JSON file.',
      cards: [
        {
          icon: 'lock',
          title: 'Encrypted Drift SQLite Vault',
          body: 'Records, labs, plans, and feelings are never saved as plaintext JSON — every sensitive table is encrypted with a 256-bit key via SQLite3MultipleCiphers.',
        },
        {
          icon: 'check-circle',
          title: 'Contract-Tested Data & Local Rules',
          body: 'All 588 substance entries pass strict engine contract tests in CI, and all 31 insight rules run deterministically on-device without calling any external LLM.',
        },
        {
          icon: 'download',
          title: 'Full Backup & Ownership',
          body: 'Versioned backup envelopes with import repair reports plus optional local folder sync on desktop keep 100% of your data under your control.',
        },
      ],
    },
    ecosystem: {
      eyebrow: 'OPEN-SOURCE ARCHITECTURE',
      title: 'Four decoupled open-source repositories',
      subtitle: 'Kinetics math, datasets, cross-platform UI kits, and the application shell are cleanly separated and independently auditable.',
      repos: [
        {
          name: 'ValenceClient',
          packageName: 'valence_app',
          license: 'GPL-3.0',
          role: 'Cross-Platform Application',
          desc: 'Windows, Android, iOS, and Web application shell, encrypted Drift storage, reminders, workbench stores, and local insights.',
          href: LINKS.clientRepo,
        },
        {
          name: 'ValencePKPD',
          packageName: 'valence_pkpd',
          license: 'GPL-3.0',
          role: 'Pure Dart PK/PD Engine',
          desc: 'Zero-Flutter pure Dart package covering multi-compartment kinetics, OU–Kalman calibration, DDI rules, and receptor tolerance ODEs.',
          href: LINKS.pkpdRepo,
        },
        {
          name: 'ValenceDrugDataList',
          packageName: 'valence_drug_data_list',
          license: 'Code MIT / Data CC BY-SA 4.0',
          role: '588-Substance Optional Library',
          desc: 'The client ships empty with no built-in data; this library is imported by the user. Covers HRT and general clinical/OTC medicines; journal psychoactive datasets are off by default and require opt-in. Validated by strict CI contract tests.',
          href: LINKS.dataRepo,
        },
        {
          name: 'ValanceUIFlutter & ValanceUI',
          packageName: 'valance_ui · @mizauka/valance-ui-vue',
          license: 'MIT',
          role: 'Cross-Platform Design System',
          desc: 'Matching Flutter and Vue 3 flat-geometric component libraries (this site runs on @mizauka/valance-ui-vue from npm) with spring physics and Monet color engine.',
          href: LINKS.uiVueRepo,
        },
      ] satisfies RepoItem[],
    },
    disclaimer: {
      title: 'Harm-Reduction & Medical Disclaimer',
      body: 'Valance is a harm-reduction and self-observation tool, not a medical device and not medical advice. PK/PD models are simplified approximations of published literature; individual physiology varies widely. Never use a curve from this app to decide or adjust a dose — always consult a qualified clinician for medical decisions.',
    },
    footer: {
      creditsTitle: 'Model & Data Lineage',
      creditsText:
        'References & acknowledgements: Oyama’s HRT Tracker · HRT-Recorder · Transmtf-HRT-Tracker · hrt.mahiro.uk · Oyama Journal · Transfeminine Science · PsychonautWiki · TripSit · Wikipedia / Wikidata. Valance is not affiliated with any of the projects above.',
      legacyLabel: 'Retired Vue App Archive (legacy-vue-app)',
      builtWith: 'Built with @mizauka/valance-ui-vue',
      siteMeta: 'This showcase site v2.0.0 · site code GPL-3.0 (per-repo licenses above)',
    },
  },
} as const

export function useSiteCopy() {
  const copy = computed(() => COPY[currentLang.value])
  return { lang: currentLang, copy, toggleSiteLang }
}
