# The Valence Project · 药历与血药浓度工作台

基于 **Vue 3 + TypeScript + [Valance UI (`@valance-ui/vue`)](https://github.com/Mizauka/ValanceUI)** 扁平几何设计系统的离线优先药历管理、药代动力学仿真、血检后验校准与 PWA 用药提醒系统。

- **在线访问（GitHub Pages）**：`https://mizauka.github.io/The-Valence-Project/`

## 设计与技术栈

| 类别 | 技术 |
|------|------|
| UI 组件库 | **[`@valance-ui/vue`](https://github.com/Mizauka/ValanceUI)**：纯直角 / 纯正圆 / 纯胶囊 + M3 Expressive 35 种几何轮廓、零阴影、高明度米白 `#FDFCF9` / 深岩灰 `#273033`、6 套预设 + 莫奈对位取色 + 9 套 Pride 配色、自绘下拉/日历/时钟选择器与类安卓统一返回栈 |
| 图表引擎 | 自研平面几何 SVG 交互图表 ([ValenceChart.vue](src/components/chart/ValenceChart.vue))：支持无损波峰/波谷像素桶抽稀、实时十字准星顶部遥测条、68%/95% 置信区间带、血检实测散点、给药时刻刻度、总览时间轴拖拽缩放、滚轮/双指缩放与 CSV/JSON/TXT 导出 |
| 药代动力学引擎 | 纯 TypeScript 核心 ([src/engine/](src/engine/))：一室 Bateman、二室精确特征根、三室双相储库级联（含全部 L'Hôpital 重根极限）、分途径 PK 参数、比率插值 & OU-Kalman + RTS 反向平滑器；以给药事件为外层循环并按消除视界截断（1,600+ 条跨年记录 < 100ms） |
| PWA 与提醒 | 支持清单安装、Service Worker 离线 App-Shell 缓存、周期用药方案定时通知推送 |
| 持久化与备份 | OPFS（串行队列防并发锁）+ 桌面端本地目录同步 (File System Access API) + JSON 全量备份导入导出 |
| 测试与构建 | Vitest + Vite 8 + `vue-tsc` + GitHub Actions 自动部署 Pages |

## 三档响应式交互

- **桌面端 (`> 1080px`)**：三栏可拖拽工作台（`VlTitleBar` + 工作台式 `VlActivityBar` + 可拖拽 `VlSplitPane` 分栏 + 多标签 `VlTabBar` + 竖向位移+淡入侧边切换 + 底部 `VlStatusBar`，支持 `Ctrl+B` / `Ctrl+Shift+B`）。
- **平板 / 折叠屏 (`641px – 1080px`)**：同层级 `1-2` / `2-3` 互斥双栏分屏，默认 4/6 分且共享镜像比例。
- **移动端 (`≤ 640px`)**：
  - **挤压式侧边栏（`VlPushDrawer`）**：非可聚焦空白区右滑 1:1 跟手挤压展开，底部适配 `safe-area-inset-bottom`；
  - **悬浮手势胶囊底栏（`VlBottomDock`）**：支持滑动切换、二维向量渐近跟随、容器与色块双层级缩放，页面间使用横向无缝纯位移切换；
  - **手势底部抽屉（`VlSheet`）**：支持半途下拉松手平滑退场，并接入 `useBackNavigation` 返回栈拦截。

## 本地开发与构建

需将 `ValanceUI` 克隆至与本仓库同级的父目录（`../ValanceUI`）：

```bash
# 1. 先构建同级 ValanceUI 组件库
pnpm --dir ../ValanceUI install
pnpm --dir ../ValanceUI build:vue

# 2. 安装并启动本项目
pnpm install
pnpm dev          # 启动开发服务器 (http://localhost:5175)
pnpm test         # 运行药代动力学、校准与 1,600 条抗压基准测试
pnpm type-check   # TypeScript 严格类型检查
pnpm build        # 类型检查并构建生产产物
```

GitHub Actions（`.github/workflows/deploy.yml`）会自动并行检出 `Mizauka/ValanceUI`、先编译 `@valance-ui/vue`，再执行测试与 Pages 发布。

## 鸣谢与参考引用

- **药物数据与药代/药效模型参考**：
  - [`hrt.mahiro.uk`](https://hrt.mahiro.uk/) — 雌二醇/抗雄（CPA / BICA）/睾酮分子量与药代参数模型参考（二相储库级联、E1-S 三室池、舌下双路径、凝胶部位差异、贴片 FIFO 零级配对与异速体重缩放）
  - [`Oyama Journal (journal.mahiro.uk)`](https://journal.mahiro.uk/) — 3,041 种物质数据库、中文译名/别名、主观作用时间轴、分段三次 Bézier「主观药效感知曲线」及 Widmark 乙醇零级消除参考
  - [`Transfeminine Science`](https://transfemscience.org/) — 雌激素临床药代动力学综述与群体模型参数
  - **公开药理学来源**：PsychonautWiki · TripSit Factsheets · Wikipedia Pharmacology · Wikidata（Oyama Journal 词条上游来源）
- **使用的开源软件**：
  - [`Vue 3`](https://vuejs.org/)（MIT）
  - [`@valance-ui/vue`](https://github.com/Mizauka/ValanceUI)（扁平几何设计系统与组件库）
  - [`Vite`](https://vite.dev/)（MIT） · `TypeScript`（Apache-2.0） · `vue-tsc` · [`Vitest`](https://vitest.dev/)（MIT）

