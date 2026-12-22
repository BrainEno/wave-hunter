# 开发路线图（Roadmap）

> **语言 / Language:** [English](ROADMAP.md) | **简体中文**

挑战赛提交截止时间：2027-01-11 08:00 太平洋时间（2027-01-12 00:00 台湾/北京时间）。公开演示站点须在评审期内保持免费可访问，至 2027-01-18 17:00 太平洋时间（2027-01-19 09:00 台湾/北京时间）结束。

## 2026 年 12 月 23 日 — 合规浏览器骨架（本地验证与 Cloudflare Pages HTTPS 预演已就绪；默认推理路由待配置）

- [x] 发布真实的双 Agent Neuro SAN 网络（`wave_hunter_assistant` -> `publisher_evidence_normalizer`，含无损规范化校验）、`agent-manifest.json` 及已解析网络 JSON。
- [x] 原样集成官方 `nsdeploy/runtime` 浏览器运行时（`public/runtime/`）。
- [x] 在真实 Chromium 浏览器（`pnpm test:browser`）中验证内部 Agent 委托与 4 项确定性浏览器动作（`search_opportunities`、`get_opportunity`、`check_eligibility`、`plan_submission_schedule`）。
- [x] 经用户显式授权后，从真正独立的源（`:4611`、`:4614`、`:4615`）加载精确命名的出版商网络并在本地标签页运行。
- [x] 在真实 Chromium 中完整验证路由隔离、BYOK Key 隔离、私有上下文（`slyData`）过滤、重定向拦截、CORS fail-closed、畸形/不支持载荷拒收、非法网络/环检测及预算耗尽保护。
- [x] 在 Cloudflare Pages 部署主站与三座独立 HTTPS 出版商节点，并通过 `.github/workflows/live-https-smoke.yml` 自动冒烟验证。
- [ ] 配置无需评委自带 Key、且带服务端费用硬上限的默认推理路由/模型（待外部基础设施就绪）。

**里程碑门槛：** 可复现的公开 HTTPS 浏览器演示，证明核心 Profile 0.2 互操作能力。

## 2026 年 12 月 31 日 — 官方证据目录、资格核查、排期、审计与双语 Agent 翻译（已完成）

- [x] 实现 Schema 校验与确定性 `pass` / `fail` / `unknown` 资格核查引擎（`src/eligibility/engine.ts`）。
- [x] 实现基于一稿多投、开放窗口、费用预算与有据可查审稿周期的确定性排期器（`src/scheduler/`）。
- [x] 缺失、过期或冲突证据严格输出 `unknown` / `stale` / `disputed`。
- [x] 精选 25 家真实英文文学出版物机会（`src/data/realCatalog.ts`：20 `verified`、3 `needs_review`、1 `stale`、1 `disputed`），与合成演示样例严格隔离。
- [x] 完善目录证据时效审计、人工重新核验工作流、JSON Schema 契约修复及确定性 Git 补丁 CLI（`scripts/apply-catalog-proposal.mjs`）。
- [x] 新增面向非英语母语写作者的双语界面（`EN` / `简体中文`）、全量离线精校中文译文、**Agent 文学翻译中心**（BYOK 路由 + 通用外部 Agent 桥接 + 外部投稿页翻译助手）以及可切换的双语中英文文档。

## 2027 年 1 月 6 日 — 出版商节点生成器与体验打磨（已完成）

- [x] 从结构化指南记录生成静态出版商产物（`pnpm nodes:check`）。
- [x] 为三座虚构出版商节点（`lantern-grove`、`briarwood`、`copper-harbor`）校验 manifest、network JSON 与 `guidelines.json`。
- [x] 完成真实 Chromium 跨源 `guidelines.json` 拉取验证与 Cloudflare Pages 独立源部署。

## 2027 年 1 月 10 日 — 演示视频与提交就绪

- [ ] 冻结功能范围并稳定公开 HTTPS 部署。
- [ ] 录制 2 分钟以内的公开 YouTube 演示视频（包含真实浏览器实操与作者讲解）。
- [ ] 确保演示使用虚构出版商名称与原创/合法授权素材。
- [ ] 准备英文项目简介与截图。
- [ ] 核验公开访问、费用上限、浏览器兼容性与评委指引，按时提交。

## 范围护栏

不引入账号系统、Career Memory、手稿上传、深度文风分析、改写、自动填表、自动投稿、支付、版权签署、数据库、队列、Redis、Kafka 或微服务。
