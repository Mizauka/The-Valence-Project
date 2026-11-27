<script setup lang="ts">
import { VlIcon, VlScrollArea } from '@valance-ui/vue'

withDefaults(
  defineProps<{
    inSheet?: boolean
    inSidebar?: boolean
  }>(),
  {
    inSheet: false,
    inSidebar: false,
  },
)

interface CitationEntry {
  title: string
  subtitle: string
  url?: string
  description: string
  tags: string[]
}

const pharmacologicSources: CitationEntry[] = [
  {
    title: 'hrt.mahiro.uk',
    subtitle: '跨性别激素药代动力学模型与参数参考',
    url: 'https://hrt.mahiro.uk/',
    description:
      '参考其雌二醇（E2 / EB / EV / EC / EN / EU）、抗雄药物（CPA 双指数 / BICA 一室模型）与睾酮（T / TC / TE / TU）分子量及参数体系；实现二相储库级联 sinh(o)/o 与 20 项泰勒级数重根解析解、E1-S 口服三室池、舌下黏膜/吞服双路径、凝胶部位吸收差异、贴片 FIFO 配对零级模型及异速体重缩放 (W/70)^(-0.25)。',
    tags: ['PK 模型', 'HRT 数据', '酯类级联'],
  },
  {
    title: 'Oyama Journal (journal.mahiro.uk)',
    subtitle: '精神活性与内分泌物质索引、时间轴与药效曲线参考',
    url: 'https://journal.mahiro.uk/',
    description:
      '参考其 3,041 种物质的索引、中文译名、常见别名、给药途径与主观效应时间轴（Onset / Comeup / Peak / Offset / After-effects），并复现其分段三次 Bézier「主观药效感知曲线」及 Widmark 乙醇零级消除计算参考。',
    tags: ['3,041 物质', '主观药效曲线', 'Widmark 模型'],
  },
  {
    title: 'Transfeminine Science',
    subtitle: '雌激素临床药代动力学综述',
    url: 'https://transfemscience.org/',
    description:
      '提供雌二醇口服、舌下、透皮贴片/凝胶及长效肌注酯类的临床研究综述、生物利用度与群体消除速率参数基础。',
    tags: ['临床综述', '群体 PK'],
  },
  {
    title: 'PsychonautWiki · TripSit · Wikipedia · Wikidata',
    subtitle: '公开药理学与化学信息上游来源',
    description:
      '为 Oyama Journal 物质条目提供上游公开剂量区间、作用时间轴、受体现有作用机制与化学分子量等基础参考信息。',
    tags: ['药效时间轴', '生物利用度', '分子量'],
  },
]

const openSourcePackages: CitationEntry[] = [
  {
    title: 'Vue 3',
    subtitle: 'vue (^3.5.32) · MIT License',
    url: 'https://vuejs.org/',
    description: '声明式、组合式响应式前端框架，驱动 Valence 多面板工作台与实时仿真状态同步。',
    tags: ['核心框架', 'MIT'],
  },
  {
    title: 'Valance UI (@valance-ui/vue)',
    subtitle: 'Mizauka/ValanceUI · 扁平几何设计系统',
    url: 'https://github.com/Mizauka/ValanceUI',
    description: '提供纯直角/纯正圆/纯胶囊几何原语、M3 Expressive 轮廓演变、零阴影令牌体系、莫奈配色、推进式手势抽屉及选择器组件。',
    tags: ['UI 组件库', '手势物理', '配色系统'],
  },
  {
    title: 'Vite · TypeScript · vue-tsc · Vitest',
    subtitle: 'Vite 8 (MIT) / TypeScript 6 (Apache-2.0) / Vitest 5 (MIT)',
    url: 'https://vite.dev/',
    description: '提供毫秒级开发构建、大型词典按需代码分割（data-journal 独立分块）、严格静态类型检查与药代模型自动化基准测试。',
    tags: ['构建工具链', '类型安全', '单元基准'],
  },
  {
    title: 'Web Platform APIs & 校准算法参考',
    subtitle: 'OPFS · File System Access · Service Worker · OU-Kalman + RTS',
    description:
      '离线优先本地存储依托 Origin Private File System 与浏览器通知/离线缓存标准；血检后验校准结合 Ornstein-Uhlenbeck 随机过程与 Rauch-Tung-Striebel 反向平滑估计置信区间。',
    tags: ['离线 PWA', 'OU-Kalman'],
  },
]
</script>

<template>
  <div class="credits-shell shape-rect" :class="{ 'is-sidebar-shell': inSidebar }">
    <div v-if="inSidebar" class="panel-header shape-rect">
      <span class="panel-title">鸣谢与开源引用</span>
      <span class="panel-badge shape-pill">CREDITS</span>
    </div>

    <component :is="inSidebar ? VlScrollArea : 'div'" :class="inSidebar ? 'pane-scroll' : 'credits-plain-host'">
      <div class="credits-view" :class="{ 'in-sheet': inSheet, 'in-sidebar': inSidebar }">
        <div v-if="!inSheet && !inSidebar" class="view-header shape-rect">
          <div class="view-title-group">
            <span class="view-accent shape-rect" />
            <h2 class="view-title">鸣谢与开源引用</h2>
          </div>
          <span class="view-sub shape-pill">CREDITS &amp; CITATIONS</span>
        </div>

    <div class="intro-callout shape-rect">
      <VlIcon name="heart" :size="15" style="color: var(--accent-primary); flex-shrink: 0" />
      <p class="intro-text">
        The Valence Project 致力于以纯本地、高响应的扁平几何工作台呈现药物代谢与主观效应记录，由衷感谢以下项目、科研综述与开源生态提供的模型基础与参考数据。
      </p>
    </div>

    <section class="credits-section">
      <div class="section-head">
        <span class="section-bar primary shape-rect" />
        <h3 class="section-title">药物数据与药代/药效模型参考</h3>
      </div>

      <div class="cards-grid">
        <article v-for="item in pharmacologicSources" :key="item.title" class="credit-card shape-rect">
          <div class="card-top">
            <div>
              <h4 class="card-title">{{ item.title }}</h4>
              <div class="card-sub">{{ item.subtitle }}</div>
            </div>
            <a
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="ext-pill shape-pill"
            >
              <span>访问</span>
              <VlIcon name="external-link" :size="11" />
            </a>
          </div>
          <p class="card-desc">{{ item.description }}</p>
          <div class="tag-row">
            <span v-for="t in item.tags" :key="t" class="tag-chip shape-pill">{{ t }}</span>
          </div>
        </article>
      </div>
    </section>

    <section class="credits-section">
      <div class="section-head">
        <span class="section-bar secondary shape-rect" />
        <h3 class="section-title">使用的开源项目与基础技术</h3>
      </div>

      <div class="cards-grid">
        <article v-for="item in openSourcePackages" :key="item.title" class="credit-card shape-rect">
          <div class="card-top">
            <div>
              <h4 class="card-title">{{ item.title }}</h4>
              <div class="card-sub">{{ item.subtitle }}</div>
            </div>
            <a
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="ext-pill shape-pill"
            >
              <span>主页</span>
              <VlIcon name="external-link" :size="11" />
            </a>
          </div>
          <p class="card-desc">{{ item.description }}</p>
          <div class="tag-row">
            <span v-for="t in item.tags" :key="t" class="tag-chip secondary shape-pill">{{ t }}</span>
          </div>
        </article>
      </div>
    </section>

        <div class="disclaimer-box shape-rect">
          <VlIcon name="info" :size="14" style="color: var(--accent-secondary-text); flex-shrink: 0" />
          <p class="disclaimer-text">
            声明：本应用内嵌的理论血药浓度估算与主观药效感知曲线均基于公开药代参数与人群平均持续时间生成，存在显著个体差异，仅供个人记录整理与科普可视化参考，不构成医疗诊断或用药指导。实际血液指标请务必以医院化验报告为准。
          </p>
        </div>
      </div>
    </component>
  </div>
</template>

<style scoped>
.credits-shell.is-sidebar-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  overflow: hidden;
  user-select: none;
}

.panel-header {
  height: 40px;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--pane-pad);
}

.panel-title {
  font-size: var(--ui-font-md);
  font-weight: 800;
  letter-spacing: 0.05em;
  color: var(--text-primary);
}

.panel-badge {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 9px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.pane-scroll {
  flex: 1;
  min-height: 0;
}

.credits-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.credits-view.in-sidebar {
  gap: 12px;
  padding: 4px var(--pane-pad) calc(24px + env(safe-area-inset-bottom, 0px)) var(--pane-pad);
}

.credits-view.in-sidebar .cards-grid {
  grid-template-columns: 1fr;
}

.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--accent-primary);
}

.view-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.view-accent {
  width: 6px;
  height: 18px;
  background-color: var(--accent-primary);
}

.view-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
}

.view-sub {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 2px 10px;
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.intro-callout {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  border-left: 3px solid var(--accent-primary);
}

.intro-text {
  margin: 0;
  font-size: var(--ui-font-md);
  line-height: 1.65;
  color: var(--text-secondary);
}

.credits-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-bar {
  width: 4px;
  height: 14px;
}

.section-bar.primary {
  background-color: var(--accent-primary);
}

.section-bar.secondary {
  background-color: var(--accent-secondary);
}

.section-title {
  margin: 0;
  font-size: var(--ui-font-base);
  font-weight: 800;
  color: var(--text-primary);
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}

.credit-card {
  padding: 12px 14px;
  background-color: var(--bg-surface);
  border: 1px solid var(--divider-hairline);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.card-title {
  margin: 0;
  font-size: var(--ui-font-md);
  font-weight: 800;
  color: var(--text-primary);
}

.card-sub {
  font-size: var(--ui-font-xs);
  color: var(--text-muted);
  margin-top: 2px;
}

.ext-pill {
  height: 22px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-font-xs);
  font-weight: 700;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  text-decoration: none;
  flex-shrink: 0;
  transition: background-color 0.16s var(--ease-standard), color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .ext-pill:hover {
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
  }
}

.card-desc {
  margin: 0;
  font-size: var(--ui-font-sm);
  line-height: 1.65;
  color: var(--text-secondary);
  flex: 1;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tag-chip {
  font-size: var(--ui-font-xs);
  font-weight: 700;
  padding: 1px 8px;
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.tag-chip.secondary {
  background-color: var(--accent-secondary-soft);
  color: var(--accent-secondary-text);
}

.disclaimer-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  background-color: var(--bg-activity);
  border-left: 3px solid var(--accent-secondary);
}

.disclaimer-text {
  margin: 0;
  font-size: var(--ui-font-xs);
  line-height: 1.65;
  color: var(--text-muted);
}
</style>
