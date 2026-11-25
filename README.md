# The Valence Project · 药历与血药浓度工作台

基于 **Vue 3 + TypeScript + CatsOnPlains 极简平面几何工作台 UI 框架** 的离线优先药历管理、药代动力学仿真、血检后验校准与 PWA 用药提醒系统。

## 设计与技术栈

| 类别 | 技术 |
|------|------|
| 运行时依赖 | **仅 `vue` 3.5**（零第三方 UI 库、零外部图表库、零图标字体包） |
| 设计体系 | CatsOnPlains Flat Geometric Design System：仅允许纯直角 (`0px`)、纯正圆 (`50%`)、纯胶囊 (`9999px`) 三种几何，零阴影，暖纸亮色 `#FAF7F2` / 深灰岩暗色 `#273033`，支持主橘 `#F87F04` / 辅青 `#20A4A4` 一键对调与圆形水波纹 View Transition |
| 图表引擎 | 自研平面几何 SVG 交互图表 ([ValenceChart.vue](src/components/chart/ValenceChart.vue))：支持无损波峰/波谷像素桶抽稀、实时十字准星顶部遥测条、68%/95% 置信区间带、血检实测散点、给药时刻刻度、极简总览时间轴拖拽缩放、滚轮/双指缩放与 CSV/JSON/TXT 导出 |
| 药代动力学引擎 | 纯 TypeScript 核心 ([src/engine/](src/engine/))：一室 Bateman、二室精确特征根、三室双相储库级联（含全部 L'Hôpital 重根极限）、分途径 PK 参数、比率插值 & OU-Kalman + RTS 反向平滑器；以给药事件为外层循环并按消除视界截断（1,600+ 条跨年记录 < 100ms）；内建非安全上下文 `generateUUID()` 降级兼容 |
| PWA 与提醒 | 支持清单安装、Service Worker 离线 App-Shell 缓存、周期用药方案定时通知推送，点击通知可直达套用方案记录用药 |
| 持久化与备份 | OPFS（串行队列防并发锁）+ 桌面端本地目录同步 (File System Access API) + JSON 全量备份导入导出 + 设置内二次确认清空全部用药记录 |
| 测试与构建 | Vitest + Vite 8 + `vue-tsc` |

## 三档响应式交互

- **桌面端 (`> 1080px`)**：VS Code 风格三栏可拖拽工作台（`TitleBar` + `ActivityBar` + 可拖拽左右 `Sash` 分栏 + 中央多标签工作区 `TabBar` + WinUI 悬浮滚动条 + 底部 `StatusBar`，支持 `Ctrl+B` / `Ctrl+Shift+B` 快捷键）。
- **小平板 / 折叠屏 (`641px – 1080px`)**：同层级 `1-2` / `2-3` 互斥双栏分屏，默认 **4/6 分**（侧栏 40% / 中心工作区 60%），切换左右栏时共享镜像比例，支持拖拽分割把手调节与双击重置。
- **移动端 (`≤ 640px`)**：
  - **全局手势挤压侧边栏**（对齐 CatsOnPlains 布局与连续 `rAF` 贝塞尔补间动画）：左侧 `ActivityBar` + 物质库 / 设置，全屏任意位置（自动屏蔽图表交互区、底部 Dock、弹出 Sheet 与表单输入）右滑 1:1 跟手挤压展开，底部集成 `env(safe-area-inset-bottom)` Safe Area 适配；
  - **悬浮定宽 3 项动画 Dock**：底部居中悬浮 `246px` 固定宽度胶囊（`曲线` / `记录` / `校准`），带方向性平移动画；
  - **下拉关闭底部 Action Sheet**：记录用药（支持快捷套用用药计划的剂量与给药途径，保留当前时间）、编辑用药、录入/编辑血检、方案编辑器与自定义物质均以纯几何底部 Sheet 弹出。

## 开发与验证

```bash
pnpm install
pnpm dev          # 启动开发服务器
pnpm test         # 运行药代动力学、校准与 1,600 条抗压基准测试
pnpm type-check   # TypeScript 严格类型检查
pnpm build        # 类型检查并构建生产产物
```
