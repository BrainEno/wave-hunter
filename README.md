# WaveHunter

> **Language:** **English** | [简体中文](README.zh-CN.md)

**Check the rules. Keep the work yours.**

WaveHunter helps independent writers — including non-English writers targeting English-language literary markets — verify whether literary submission opportunities' published rules fit their work. It reads official guidelines, checks concrete constraints, provides bilingual (`EN` / `简体中文`) rule views with an Agent-Powered Literary Translation Hub, and helps plan a compliant submission sequence. It does not judge literary merit, analyze style, rewrite manuscripts, or generate creative work.

## Challenge MVP

- English-language fiction and poetry (including speculative fiction).
- Official-source evidence for every material rule.
- Deterministic eligibility and conflict checks: `pass`, `fail`, `unknown`.
- Submission scheduling using simultaneous-submission rules, open windows, fees, and evidenced response times.
- Static publisher nodes that publish machine-readable manifests, networks, and `guidelines.json`.
- Local Word Counter privacy: WaveHunter never automatically reads manuscript text from the local Word Counter; manuscript text entered there is processed strictly in the browser and never uploaded.
- Optional **Agent-Powered Literary Translation Hub**: built-in curated Chinese glosses work offline; the optional External Submission Page Assistant lets you manually paste text and, only after you inspect the preview and explicitly confirm, sends it to your own configured BYOK Agent endpoint. WaveHunter cannot automatically detect whether arbitrary pasted text contains personal manuscript prose. API keys remain in component memory only, are sent via the `Authorization` header, and are never written to URLs, `localStorage`, or logs.
- **Local Submission Tracker & Conflict Guard (`src/tracker/`)**: 100% browser-local metadata-only work registry and submission log with real-time simultaneous-submission conflict detection, post-acceptance withdrawal obligation alerts, multi-currency fee ledger and budget headroom forecaster, conflict-free next-wave replacement queue, response-time forecasting, portable JSON/CSV/Markdown backups, and RFC 5545 `.ics` calendar export.
- **Literary Rights & Contract Clause Risk Analyzer (`src/rights/`)**: evidence-grounded 12-dimension rights comparison matrix across all catalog markets plus a 100% offline pasted contract/rights clause scanner identifying red flags, cautions, and author-friendly protections.
- **Submission Pre-Flight Gate, Blind-Reading Scrub & English Correspondence Builder (`src/templates/`, `src/discovery/`)**: unified pre-submission readiness gate, 7-factor explainable market fit scoring, in-memory blind-reading identity leak & William Shunn manuscript format checker, and 100% offline idiomatic English Cover Letter, Withdrawal Notice, Status Query, and Rights Clarification templates with Chinese literary etiquette guidance.
- **Profile 0.2 Conformance & Privacy Self-Audit (`src/conformance/`)**: deterministic in-browser verification of protocol baseline, real-vs-synthetic provenance isolation, HTTPS evidence coverage, recursive manuscript-text privacy invariants, tracker referential hygiene, and EN/ZH-CN dictionary parity with JSON and bilingual Markdown audit exports.
- **Atelier Press Editorial Design System (`src/design-system/`, `src/components/shell/`, `src/components/discovery/`)**: 100% CSP-compliant literary design language with three WCAG 2.1 AA-verified themes (Atelier Paper, Nocturne Ink, Archival Sepia), comfortable/compact density modes, `⌘K` Command Palette, pure-SVG editorial visualizations, Multi-View Discovery Gallery (Split / Magazine / Table), live WCAG Contrast & W3C DTCG Token Showcase Drawer, and monochrome print monograph styling. See [Design System Architecture](docs/DESIGN_SYSTEM.md).

No accounts, Career Memory, automatic manuscript uploads, deep analysis, form filling, automatic submission, database, queue, Redis, Kafka, or microservices.

## Current status

WaveHunter is an integrated Vite/React application using the pinned upstream `nsdeploy/runtime` browser bundle (`public/runtime/`, Apache-2.0) with a curated **Real Publisher Opportunity Catalog** (25 real English-language literary publications collected directly from official publisher guidelines on 2026-12-22 — 20 `verified`, 3 `needs_review`, 1 `stale`, 1 `disputed` — with fail-closed eligibility/scheduler propagation, structured rights normalization for explicit verbatim grants, and strict separation from synthetic demo fixtures), a genuine two-agent network (`wave_hunter_assistant` delegating to internal helper `publisher_evidence_normalizer` with a lossless validation boundary), four registered deterministic browser actions (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`), and three static fictional publisher nodes (`lantern-grove`, `briarwood`, `copper-harbor`).

Verification layers are tracked separately:

- **Implemented in source**: curated real-publisher catalog (`src/data/realCatalog.ts`, 25 real publications across literary fiction, speculative/SFF, poetry, and flash/indie journals), strictly separated synthetic demo fixtures (`src/data/demoCatalog.ts`), two-agent network (`public/wave_hunter.network.json`), manifest (`public/agent-manifest.json`), four deterministic runtime actions (`src/agent/runtimeActions.ts`), origin trust/consent/fetch-guard/provenance security layer (`src/agent/security/`), speculative-fiction writer workflow UI (`src/agent/AgentWorkbench.tsx`), local word counter, eligibility engine, scheduler, and publisher-node generator (`src/publisherNode/`).
- **Covered by automated unit/schema tests (`pnpm test`, `pnpm nodes:check`)**: real-catalog evidence/freshness/conflict/edge-case tests (`src/data/realCatalog.test.ts`), domain validation, JSON Schema contracts, deterministic eligibility/scheduling, recursive manuscript-privacy guards, security modules, runtime action registration, lossless evidence-normalization validation, and publisher-node artifact generation.
- **Verified in a real Chromium browser (`pnpm test:browser`)**: real-catalog discovery/eligibility UI with strict synthetic-fixture separation plus multi-origin localhost interoperability across six distinct HTTP origins (app `:4173`, Lantern Grove `:4611`, test LLM router `:4612`, attacker `:4613`, Briarwood `:4614`, Copper Harbor `:4615`), proving internal two-agent delegation, CRUSE-confirmed deterministic `check_eligibility`, explicit consent allow/deny/revoke/identity-swap, redirect fail-closed, router isolation, BYOK key isolation, private-context `slyData` filtering, CORS failure, malformed/unexpected/unsupported payloads, invalid networks, missing agent refs, cycle detection, and budget exhaustion.
- **Verified on public HTTPS hosting**: Automated CI (`live-https-smoke.yml` / `scripts/verify-live-deployment.mjs`) verifies deployment of the app and all three fictional publisher nodes across four distinct Cloudflare Pages HTTPS origins (`wavehunter-preview.pages.dev`, `wh-lantern-grove-preview.pages.dev`, `wh-briarwood-preview.pages.dev`, `wh-copper-harbor-preview.pages.dev`) for every pushed commit SHA. A funded no-key default inference router with a server-side spending cap for judges remains an external infrastructure item; see [Publisher Node Deployment Guide](docs/PUBLISHER_NODE_DEPLOYMENT.md) for deployment details.

See the [roadmap](docs/ROADMAP.md), [compliance checklist](docs/OPEN_AGENTIC_WEB_COMPLIANCE.md), [gap analysis](docs/OPEN_AGENTIC_WEB_GAP_ANALYSIS.md), and [runtime integration notes](docs/NSDEPLOY_RUNTIME.md) for full details and remaining blockers.

## Normative challenge specification

The challenge rules require the specification published at the start of the submission period. That snapshot is MVP Profile 0.2 (2026-11-06), commit [fd872b9](https://github.com/cognizant-ai-labs/agentic-web/commit/fd872b9221aeb8ff762b75a5badbf84b23c133cc). The official repository later published Profile 0.3; do not silently treat it as the contest baseline.

- [Official rules](https://cognizant-agenticweb.devpost.com/rules)
- [Pinned Profile 0.2](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- [nsDeploy reference runtime](https://github.com/cognizant-ai-lab/nsdeploy)

## License

The official Devpost overview describes the challenge as an open-source initiative and says that what participants build is open source. The formal rules do not separately state that a GitHub repository must be public or name a required license. This repository is public but currently has no LICENSE. The maintainer must choose a license before we publish reusable project code or community tools; do not add one without approval.
