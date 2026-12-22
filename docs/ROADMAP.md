# Roadmap

> **Language:** **English** | [简体中文](ROADMAP.zh-CN.md)

Submission deadline: 2027-01-11 08:00 Pacific Time (2027-01-12 00:00 Taiwan Time). The public demo must remain free and accessible through judging, ending 2027-01-18 17:00 Pacific Time (2027-01-19 09:00 Taiwan Time).

## Dec 23, 2026 — Conforming browser skeleton (locally verified & Cloudflare Pages HTTPS staging live; default router pending)

- [x] Publish a genuine two-agent Neuro SAN network (`wave_hunter_assistant` -> `publisher_evidence_normalizer` with lossless normalization validation), `agent-manifest.json`, and resolved network JSON in source.
- [x] Use official `nsdeploy/runtime` browser runtime as-is (`public/runtime/`).
- [x] Demonstrate internal-agent delegation and registered deterministic browser actions (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`) in real Chromium (`pnpm test:browser`).
- [x] After explicit user consent, load exact named publisher networks from genuinely distinct origins (`:4611`, `:4614`, `:4615`) and run locally in the caller tab.
- [x] Demonstrate router isolation, BYOK key isolation, private-context (`slyData`) filtering, redirect protection, CORS fail-closed, malformed/unexpected/unsupported payload rejection, invalid network/missing ref/cycle detection, and budget exhaustion in real Chromium (`pnpm test:browser`).
- [x] Deploy public HTTPS site and three distinct HTTPS publisher-node origins on Cloudflare Pages (`wavehunter-preview.pages.dev`, `wh-lantern-grove-preview.pages.dev`, `wh-briarwood-preview.pages.dev`, `wh-copper-harbor-preview.pages.dev`), verified automatically on push via `.github/workflows/live-https-smoke.yml`.
- [ ] Verify working default router/model without judge credentials and with a server-side spending cap (blocked by external router/credential infrastructure).

**Exit gate:** repeatable public HTTPS browser demo proves the core Profile 0.2 interoperability checks.

## Dec 31, 2026 — Evidence data, qualification, scheduler (complete)

- [x] Implement schema validation and deterministic `pass`/`fail`/`unknown` qualification (`src/eligibility/engine.ts`).
- [x] Implement deterministic scheduling for simultaneous-submission rules, open windows, fees/budget, and evidenced response times (`src/scheduler/`).
- [x] Missing, stale, or conflicting evidence yields `unknown` / `stale` / `disputed`.
- [x] Connect `check_eligibility` and `plan_submission_schedule` to the official nsDeploy browser runtime and expose the speculative-fiction writer workflow in `AgentWorkbench`.
- [x] Curate 25 real literary submission opportunities from official publisher pages (`src/data/realCatalog.ts` — 20 `verified`, 3 `needs_review`, 1 `stale`, 1 `disputed`, failing closed on unverified/stale/disputed evidence and normalizing structured rights only from explicit verbatim grants), kept strictly separate from synthetic demo fixtures (`src/data/demoCatalog.ts`).

**Exit gate:** complete eligibility check with official-source evidence for every material result.

## Jan 6, 2027 — Publisher-node generator and polish (complete)

- [x] Generate static publisher artifacts from structured guideline records (`pnpm nodes:check`).
- [x] Validate manifest, network JSON, and `guidelines.json` for three distinct fictional publisher nodes (`lantern-grove`, `briarwood`, `copper-harbor`).
- [x] Complete multi-origin `guidelines.json` browser-fetch verification in Chromium across distinct localhost origins (`:4611`, `:4614`, `:4615`).
- [x] Deploy the three fictional publisher nodes on distinct public HTTPS Cloudflare Pages origins (`wh-lantern-grove-preview.pages.dev`, `wh-briarwood-preview.pages.dev`, `wh-copper-harbor-preview.pages.dev`).

## Jan 10, 2027 — Demo and submission readiness

- [ ] Freeze scope and stabilize public HTTPS deployments.
- [ ] Record a public YouTube video shorter than two minutes with browser footage and the entrant explaining the project.
- [ ] Use fictional publisher names and original/cleared assets.
- [ ] Prepare English description and screenshots.
- [ ] Verify public access, cost caps, browser compatibility, and judge instructions.
- [ ] Submit before the official deadline.

## Scope guardrails

No accounts, Career Memory, manuscript uploads, deep analysis, rewriting, form filling, automatic submission, payment, rights acceptance, database, queue, Redis, Kafka, or microservices. Add no process documents or gates unless they prevent a demonstrated risk.
