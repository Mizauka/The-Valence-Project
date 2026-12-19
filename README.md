# The Valence Project · 产品介绍页

本仓库现作为 **Valance** 的官方产品介绍与下载入口网站（部署于 `https://mizauka.github.io/The-Valence-Project/`），使用 Vue 3 与 npm 包 [`@mizauka/valance-ui-vue`](https://www.npmjs.com/package/@mizauka/valance-ui-vue) 构建。

> **关于原 Vue 网页版应用**：Vue 版药历应用本体已停止维护，最终完整代码已归档至本仓库的 [`legacy-vue-app`](https://github.com/Mizauka/The-Valence-Project/tree/legacy-vue-app) 分支与同名 tag。Valance 的全部新功能与跨平台迭代现统一在 **[Mizauka/ValanceFlutter](https://github.com/Mizauka/ValanceFlutter)** 维护。

## 应用与生态入口

- **Web 在线版（Flutter Wasm + JS）**：`https://mizauka.github.io/ValanceFlutter/`
- **客户端下载（Windows / Android / iOS）**：`https://github.com/Mizauka/ValanceFlutter/releases`
- **应用主仓库（Flutter）**：[`Mizauka/ValanceFlutter`](https://github.com/Mizauka/ValanceFlutter)（GPL-3.0）
- **药代/药效引擎（Dart）**：[`Mizauka/ValencePKPD`](https://github.com/Mizauka/ValencePKPD)（MIT）
- **物质数据集（2,970 种物质）**：[`Mizauka/ValenceDrugDataList`](https://github.com/Mizauka/ValenceDrugDataList)（CC BY-SA 4.0）
- **设计系统**：[`Mizauka/ValanceUIFlutter`](https://github.com/Mizauka/ValanceUIFlutter)（Flutter · MIT） / [`Mizauka/ValanceUI`](https://github.com/Mizauka/ValanceUI)（Vue 3 · `@mizauka/valance-ui-vue` · MIT）

## 本地开发与构建

```bash
pnpm install
pnpm dev          # 启动本地预览 (http://localhost:5175)
pnpm type-check   # TypeScript 类型检查
pnpm build        # 类型检查并构建生产静态站
```
