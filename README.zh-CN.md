# WaveHunter

> **语言 / Language:** [English](README.md) | **简体中文**

**核对投稿规则，守住作品主权。**

WaveHunter 专为独立写作者——尤其是面向英语国家文学市场投稿的非英语母语作家——打造，帮助你基于出版商官方征稿指南核对具体投稿限制，规划合规的投稿排期。它提供双语界面（`EN` / `简体中文`）、内置精校中文投稿译文与 **Agent 驱动的文学投稿翻译中心**，绝不评判文学优劣、不分析文风、不改写手稿，也不会自动上传本地字数统计器中的手稿正文。

## 核心能力（Challenge MVP）

- **英语文学投稿机会核查**：覆盖英语小说与诗歌（含科幻/奇幻/推想文学、纯文学、微小说、非虚构）。
- **双语界面与 Agent 文学翻译中心（面向非英语母语写作者）**：
  - 顶部一键切换 `EN | 中文`（持久化于本地浏览器，自动同步 `<html lang>`）。
  - **内置精校中文译文**：全部 25 家真实英文出版物及 8 条合成演示样例均提供离线秒开的精校简体中文摘要、版权说明与官方证据译文，并支持一键展开英文原文对照。
  - **用户自有 Agent 翻译接口**：支持一键连接用户自己的 OpenAI 兼容 BYOK 路由（仅限 HTTPS 或 `localhost`），或通过通用外部 Agent 桥接（复制注入 14 条文学出版术语表的提示词，粘贴并严格校验 `wavehunter-opportunity-translation/v1` JSON 译文包），以及可选的**外部投稿指南翻译助手**。WaveHunter 不会自动读取本地字数统计器（Word Counter）中的手稿内容，该处文本仅在浏览器本地处理；外部投稿指南翻译助手允许用户主动粘贴文本，仅在用户检查预览并明确确认后才会发送至用户自行配置的 BYOK Agent 端点。WaveHunter 无法自动识别任意粘贴内容是否包含个人手稿；API Key 仅保留在组件内存中，通过 `Authorization` 请求头发送，不写入 URL、`localStorage` 或日志。
- **官方证据驱动**：每条关键规则（字数、费用、截稿时间、一稿多投、版权、AI 政策）均附官方来源链接、原文摘录与核验时间戳。
- **确定性三值资格与冲突核查**：严格输出 `pass`（符合）、`fail`（不符合）、`unknown`（未知/证据不足/冲突），绝不猜测。
- **保守投稿排期器**：基于一稿多投政策、开放窗口、费用预算与有据可查的审稿周期规划投稿顺序。
- **静态出版商节点**：发布符合机器可读规范的 manifest、Agent 网络与 `guidelines.json`。
- **本地字数统计器隐私保护**：WaveHunter 不会自动读取本地字数统计器（Word Counter）中的手稿内容，该处手稿文本仅在浏览器本地处理，不会上传。
- **本地投稿追踪、冲突守卫与替补波次队列（`src/tracker/`）**：100% 浏览器本地纯元数据作品登记与投稿日志，内置实时一稿多投违规检测、录用后撤稿义务警报、多币种审稿费账本与预算预测、冲突过滤后的下一波替补刊物推荐、审稿周期预测、JSON/CSV/Markdown 便携备份以及 RFC 5545 `.ics` 日历导出。
- **文学版权条款与合同风险分析器（`src/rights/`）**：基于官方证据的 12 维度全目录版权对比矩阵，内置 100% 离线运行的合同/版权条款扫描器，自动标注高危红旗、签约前须核实条款与作者友好保障。
- **发前自检门禁、匿名审稿防泄密检查与英文信函生成器（`src/templates/`、`src/discovery/`）**：整合资格、冲突、版权与格式的发前门禁、7 维可解释刊物适配评分、纯内存匿名审稿身份泄密与 Shunn 排版自检，以及 100% 离线生成的地道英文投稿附信、撤稿函、审稿进度询问信与版权确认函（附中文英美期刊投稿礼仪提示）。
- **Open Agentic Web Profile 0.2 合规与隐私自检（`src/conformance/`）**：实时确定性核查协议基线、真实与演示目录隔离、HTTPS 官方证据完整性、递归手稿隔离不变量、追踪器引用健康度与中英文词典键集一致性，支持导出 JSON 与双语 Markdown 自检报告。
- **Atelier Press（印社手稿）编辑级设计体系（`src/design-system/`、`src/components/shell/`、`src/components/discovery/`）**：100% CSP 合规零外链文学出版设计语言，内置三套通过 WCAG 2.1 AA 校验的主题（印社素纸、墨夜灯影、典藏羊皮）、舒适/紧凑密度切换、`⌘K` 命令面板、纯 SVG 编辑级数据可视化、多视图发现画廊（分栏 / 刊物封面网格 / 速览表）、实时 WCAG 对比度与 W3C DTCG 令牌展厅抽屉，以及出版级单行本打印排版。详见 [DESIGN_SYSTEM.zh-CN.md](docs/DESIGN_SYSTEM.zh-CN.md)。

无账号系统、无云端职业记忆、无自动手稿上传、无深度文风分析、无自动填表或自动投稿，也不依赖后端数据库、队列、Redis、Kafka 或微服务。

## 当前状态

WaveHunter 是一个集成的 Vite/React 应用，内置固定版本的上游 `nsdeploy/runtime` 浏览器运行时（`public/runtime/`，Apache-2.0 协议），并包含：

- **精选真实出版物目录（`src/data/realCatalog.ts`）**：25 家真实英文文学出版物（2026-12-22 直接核对官方征稿页：20 条 `verified`、3 条 `needs_review`、1 条 `stale`、1 条 `disputed`），具备 fail-closed 资格/排期传播、基于原文的结构化版权规范化，且与合成演示样例（`src/data/demoCatalog.ts`）严格隔离。
- **双 Agent 协作网络**：`wave_hunter_assistant` 委托内部助手 `publisher_evidence_normalizer`（含无损边界校验），并注册 4 个确定性浏览器动作（`search_opportunities`、`get_opportunity`、`check_eligibility`、`plan_submission_schedule`）。
- **三座静态虚构出版商节点**：`lantern-grove`、`briarwood`、`copper-harbor`。

各验证层独立追踪：

- **源码实现**：真实出版物目录、合成演示样例、双语 i18n 与 Agent 翻译桥接（`src/i18n/`、`src/components/AgentTranslatorPanel.tsx`）、双 Agent 网络、来源信任/授权/Fetch 守卫/溯源安全层（`src/agent/security/`）、本地字数统计、资格引擎、排期器、目录审计与 CLI 提案差异工具（`scripts/apply-catalog-proposal.mjs`）以及出版商节点生成器（`src/publisherNode/`）。
- **自动化单元测试与 Schema 校验（`pnpm test`、`pnpm nodes:check`）**：覆盖真实目录证据/时效/冲突测试、领域校验、JSON Schema 契约、双语字典与 Agent 翻译包校验、确定性资格与排期、递归手稿隐私守卫及安全模块。
- **真实 Chromium 浏览器端到端验证（`pnpm test:browser`）**：覆盖双语切换与 Agent 翻译工作流、真实目录与合成样例严格隔离，以及跨 6 个独立本地 HTTP 源的多源互操作与安全防护验证。
- **公开 HTTPS 托管验证**：GitHub Actions（`live-https-smoke.yml` / `scripts/verify-live-deployment.mjs`）对每次推送自动验证部署在 4 个独立 Cloudflare Pages HTTPS 源上的主应用与三座虚构出版商节点。

## 核心文档索引（支持中英文切换）

| 文档 | English | 简体中文 |
| --- | --- | --- |
| 项目愿景（Vision） | [VISION.md](docs/VISION.md) | [VISION.zh-CN.md](docs/VISION.zh-CN.md) |
| 产品需求（PRD） | [PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | [PRODUCT_REQUIREMENTS.zh-CN.md](docs/PRODUCT_REQUIREMENTS.zh-CN.md) |
| 投稿资格与排期流程 | [SUBMISSION_WORKFLOW.md](docs/SUBMISSION_WORKFLOW.md) | [SUBMISSION_WORKFLOW.zh-CN.md](docs/SUBMISSION_WORKFLOW.zh-CN.md) |
| 数据模型（Data Model） | [DATA_MODEL.md](docs/DATA_MODEL.md) | [DATA_MODEL.zh-CN.md](docs/DATA_MODEL.zh-CN.md) |
| 系统架构（Architecture） | [ARCHITECTURE.md](docs/ARCHITECTURE.md) | [ARCHITECTURE.zh-CN.md](docs/ARCHITECTURE.zh-CN.md) |
| 信任与隐私边界 | [TRUST_AND_PRIVACY.md](docs/TRUST_AND_PRIVACY.md) | [TRUST_AND_PRIVACY.zh-CN.md](docs/TRUST_AND_PRIVACY.zh-CN.md) |
| 开发路线图（Roadmap） | [ROADMAP.md](docs/ROADMAP.md) | [ROADMAP.zh-CN.md](docs/ROADMAP.zh-CN.md) |
| 出版商节点部署指南 | [PUBLISHER_NODE_DEPLOYMENT.md](docs/PUBLISHER_NODE_DEPLOYMENT.md) | [PUBLISHER_NODE_DEPLOYMENT.zh-CN.md](docs/PUBLISHER_NODE_DEPLOYMENT.zh-CN.md) |

## 规范基准（Challenge Specification）

本项目遵循挑战赛启动时发布的规范快照：MVP Profile 0.2（2026-11-06，commit [fd872b9](https://github.com/cognizant-ai-labs/agentic-web/commit/fd872b9221aeb8ff762b75a5badbf84b23c133cc)）。

- [官方规则](https://cognizant-agenticweb.devpost.com/rules)
- [固定版本 Profile 0.2 规范](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- [nsDeploy 参考运行时](https://github.com/cognizant-ai-lab/nsdeploy)

## 许可证说明

本仓库目前公开但尚未添加 `LICENSE` 文件。在正式发布可复用代码或社区工具前，须由维护者明确选定许可证；未经批准不得擅自添加。
