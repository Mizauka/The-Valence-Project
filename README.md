# The Valence Project · 产品介绍页

本仓库现作为 **Valance** 的官方产品介绍与下载入口网站（部署于 `https://mizauka.github.io/The-Valence-Project/`），使用 Vue 3 与 npm 包 [`@mizauka/valance-ui-vue`](https://www.npmjs.com/package/@mizauka/valance-ui-vue) 构建。

> **关于原 Vue 网页版应用**：Vue 版药历应用本体已停止维护，最终完整代码已归档至本仓库的 [`legacy-vue-app`](https://github.com/Mizauka/The-Valence-Project/tree/legacy-vue-app) 分支与同名 tag。Valance 的全部新功能与跨平台迭代现统一在 **[Mizauka/ValenceClient](https://github.com/Mizauka/ValenceClient)** 维护。

## 应用与生态入口

- **Web 在线版（Flutter Wasm + JS）**：`https://mizauka.github.io/ValenceClient/`
- **客户端下载（Windows / Android / iOS）**：`https://github.com/Mizauka/ValenceClient/releases`
- **应用主仓库（Flutter）**：[`Mizauka/ValenceClient`](https://github.com/Mizauka/ValenceClient)（GPL-3.0）
- **药代/药效引擎（Dart）**：[`Mizauka/ValencePKPD`](https://github.com/Mizauka/ValencePKPD)（GPL-3.0）
- **可选物质数据集（588 种物质、46 个 DDI 类别、414 条相互作用规则，其中 258 条主动告警）**：[`Mizauka/ValenceDrugDataList`](https://github.com/Mizauka/ValenceDrugDataList)（代码 MIT / 数据 CC BY-SA 4.0）。客户端安装后**默认空库、不内置任何药物数据**，标准药物库由用户主动导入；其中 journal（精神活性）数据集默认关闭，须 opt-in 启用。
- **设计系统**：[`Mizauka/ValanceUIFlutter`](https://github.com/Mizauka/ValanceUIFlutter)（Flutter · MIT） / [`Mizauka/ValanceUI`](https://github.com/Mizauka/ValanceUI)（Vue 3 · `@mizauka/valance-ui-vue` · MIT）

## 本站许可与版本

- 本介绍站版本：`v2.0.0`（见 `package.json` 的 `version`）；页面顶部徽章标注的是**客户端**版本（`v3.0.0-alpha.7`），两者不要混读。
- 本站代码许可：**GPL-3.0**（见 [`LICENSE`](LICENSE)）。生态内各仓库许可不同：ValenceClient / ValencePKPD 为 GPL-3.0，ValenceDrugDataList 代码 MIT / 数据 CC BY-SA 4.0，ValanceUI 设计系统为 MIT。

## 本地开发与构建

```bash
pnpm install
pnpm dev          # 启动本地预览 (http://localhost:5175)
pnpm type-check   # TypeScript 类型检查
pnpm build        # 类型检查并构建生产静态站
```
