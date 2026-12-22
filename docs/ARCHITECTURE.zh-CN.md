# 系统架构（Architecture）

> **语言 / Language:** [English](ARCHITECTURE.md) | **简体中文**

## 架构目标

优先证明 Open Agentic Web 协议合规性，再逐步扩展完整目录体验：以单个浏览器站点、一个已发布的 Neuro SAN 网络、一套确定性资格核查核心、可控的静态 JSON 数据源与双语/Agent 翻译层为骨架。

## 核心组件

1. **WaveHunter 浏览器站点：** 人机交互界面、授权弹窗（Consent UI）、本地字数统计、双语界面（`EN` / `简体中文`）、Agent 文学翻译中心与结构化结果渲染。
2. **已发布的 Agent 网络：** `agent-manifest.json`、已解析网络 JSON，以及在使用命名对等链接时提供的 `links.json`。
3. **nsDeploy 浏览器运行时：** 原样使用的官方上游 JavaScript 运行时（`public/runtime/`）。
4. **确定性规则核心：** WaveHunter 自研纯 TypeScript 函数，负责资格核查、冲突检测与保守排期。
5. **双语与 Agent 翻译层（`src/i18n/`）：** 零外部依赖的轻量级 React i18n 上下文、全量 25 家真实出版物与 8 条演示样例的离线精校中文词条，以及严格校验的 `wavehunter-opportunity-translation/v1` 用户 Agent 翻译桥接（支持 BYOK 路由或通用外部 Agent 提示词/JSON 导入）。
6. **静态数据与 CLI 维护闭环：** 仓库托管的结构化数据（真实出版物与合成演示样例严格分离），配合本地 `scripts/apply-catalog-proposal.mjs` 将通过验证的更新提案生成确定性 Git 补丁。
7. **出版商节点：** 独立托管的静态 Agent 产物与支持 CORS 的 `guidelines.json`。

## 执行模型

对等网络（Peer Network）并非远程 Agent 服务器调用。调用方的浏览器运行时在获得用户明确授权后，拉取对等节点的 manifest 与已解析网络定义，执行 Schema 校验，随后使用调用方当前路由与执行预算在本地浏览器中运行对等 Agent。

跨源站点动作传输超出 MVP Profile 0.2 范围，不得构建。跨源拉取出版商 `guidelines.json` 与对等网络加载器相互独立，且同样强制执行用户授权与严格校验。

## 确定性核心

站点 UI 与 Agent 动作层共用同一套纯 TypeScript 确定性函数。每条规则输出 `pass`、`fail` 或 `unknown`，并附官方来源 URL、原文摘录与核验时间戳。过期或存在冲突的证据严格降级为 `unknown`。手稿正文绝不作为输入。

## 运行时与 TypeScript 边界

WaveHunter 自有代码启用严格 TypeScript 与 `no any`。上游 `nsDeploy` JavaScript 产物（`public/runtime/`）保持原样，不纳入本地 TypeScript/ESLint 范围，并保留原始开源协议声明。

## 部署与安全

使用公开 HTTPS 托管，对等演示节点部署在真正独立的 HTTPS 源（而非同源子路径）并开启 CORS。BYOK 路由凭证仅留存调用方浏览器内存，且 BYOK 端点仅允许 HTTPS 或本机回环（`localhost` / `127.0.0.1`）。对等节点指令与外部指南文件均视为不可信输入，绝不绕过确定性校验与隐私守卫。
