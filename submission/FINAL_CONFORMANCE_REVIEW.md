# WaveHunter — Final Conformance, Privacy & Submission Audit

- **Audit date**: 2026-12-23
- **Audited baseline**: `main` commit `e1f786393cea2cba56efffb3b80a5feb4361b8aa` (including merged PR #28)
- **Normative specification**: Open Agentic Web MVP Profile 0.2 (dated 2026-11-06, pinned upstream commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`). Profile 0.3 is **not** substituted as the contest baseline.
- **Audited references**:
  - `docs/OPEN_AGENTIC_WEB_COMPLIANCE.md` (actual conformance checklist; Issue #5's reference to `docs/CONFORMANCE_CHECKLIST.md` points to a non-existent path)
  - `docs/decisions/ADR-0006-manuscript-privacy.md` (actual manuscript privacy decision; Issue #5 mistakenly cites ADR-0007 for privacy)
  - `docs/decisions/ADR-0007-eligibility-and-scheduling.md` (deterministic eligibility and scheduling decision)
  - GitHub Issue #1 (remains **OPEN** — external funded no-key default router blocker) and Issue #5 (submission packaging)

## 1. Conformance & Privacy Verification Matrix (12 Required Checks)

Each item explicitly separates what is implemented, unit-tested, verified in local multi-origin Chromium (`pnpm test:browser`), verified on public HTTPS, or blocked by external infrastructure.

| # | Audit Dimension | Implemented in Source | Automated Tests (`pnpm test` / `nodes:check`) | Local Multi-Origin Chromium (`pnpm test:browser`) | Public HTTPS (`pages.dev`) | External Blocker / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Public app & 3 fictional publisher-node HTTPS availability | Yes | Yes (`nodes:check`) | Yes (`:4173`, `:4611`, `:4614`, `:4615`) | **Verified** on 2026-12-23 across all 4 Cloudflare Pages HTTPS origins matching commit `e1f7863` | Must stay live through judging end (2027-01-18 17:00 PT) |
| 2 | Manifest & resolved two-agent network artifacts (`agent-manifest.json`, `wave_hunter.network.json`, peer networks, `guidelines.json`) | Yes | Yes (`agentNetwork.test.ts`, `nodes:check`) | Yes | **Verified** (HTTP 200, `application/json`, no unexpected redirects, `synthetic: true` & `fictional: true` on all 3 peer `guidelines.json`) | None |
| 3 | Real browser execution of vendored official `nsDeploy` runtime (`public/runtime/`, Apache-2.0) | Yes (untouched) | Yes (scope exclusion verified) | **Verified** (`internal-delegation-and-capabilities.spec.ts`, `local-action-receipt.spec.ts`) | Clean-browser page boot verified on `https://wavehunter-preview.pages.dev` (Chrome `159.0.8154.58`, 0 errors); live LLM-routed execution **blocked** | **Blocked (Issue #1)**: default router `https://api.otari.ai/api/v1` returns HTTP 401 without a key |
| 4 | Internal-agent delegation (`wave_hunter_assistant` -> `publisher_evidence_normalizer` with lossless provenance validation) | Yes | Yes | **Verified** (real `nsDeploy` trace + fail-closed tests for skipped/malformed/corrupted normalizer) | **Blocked** without funded public default router or judge BYOK key | **Blocked (Issue #1)** for no-key public HTTPS run |
| 5 | Explicit peer-origin consent (destination origin & purpose shown pre-contact; allow/deny/revoke/identity-swap; redirect to new origin fails closed) | Yes | Yes | **Verified** (`consent-flow.spec.ts`, `redirect-security.spec.ts`) | **Not yet verified** end-to-end with live LLM turn on public HTTPS due to Issue #1 router blocker | **Blocked (Issue #1)** for live no-key LLM turn |
| 6 | Router inheritance & BYOK key isolation (peer inherits caller router, rogue peer `llm_router` ignored, BYOK key sent only to selected router) | Yes | Yes | **Verified** (`cross-origin-peer.spec.ts`, `security-boundaries.spec.ts`) | **Not yet verified** on public HTTPS without live router | **Blocked (Issue #1)** for default router; BYOK isolation verified in local multi-origin Chromium |
| 7 | Private-context (`slyData`) filtering | Yes | Yes | **Verified** (`security-boundaries.spec.ts` using unique sentinel `WAVEHUNTER_PRIVATE_SENTINEL_9f4a2c8e`) | **Not yet verified** on public HTTPS without live router | Local multi-origin Chromium proves sentinel absent from peer requests, remote prompts, UI, and audit logs |
| 8 | Negative fail-closed behavior (invalid network, missing agent ref, composition cycle, budget exhaustion, denied origin, CORS failure, malformed payloads) | Yes | Yes | **Verified** (`security-boundaries.spec.ts`, `protocol-failures.spec.ts`, `consent-flow.spec.ts`) | **Not yet verified** on public HTTPS without live router | All negative cases fail closed with visible errors and zero fabricated decisions in local Chromium |
| 9 | CORS and CSP behavior | Yes | Yes | **Verified** (`csp.spec.ts`, `cross-origin-peer.spec.ts`, `security-boundaries.spec.ts`) | **Verified**: `Access-Control-Allow-Origin: *` on all 4 origins' JSON artifacts; enforcing `<meta http-equiv="Content-Security-Policy">` present on `https://wavehunter-preview.pages.dev` with **0 CSP violations** in Chrome `159.0.8154.58` | Note: CSP is delivered via production `<meta http-equiv="Content-Security-Policy">` rather than HTTP response header |
| 10 | Manuscript privacy (ADR-0006): no manuscript body in MCP arguments, peer requests, prompts, logs, analytics, traces, or remote storage; local word count | Yes | Yes (`coreActions.test.ts`, `wordCounter.test.ts`) | **Verified** (`workbench-features.spec.ts`, `security-boundaries.spec.ts`) | Local word counter verified in clean browser; zero analytics/third-party scripts | Compliant with ADR-0006 |
| 11 | Real-vs-synthetic publisher provenance separation (25 real records in `src/data/realCatalog.ts` vs. synthetic demo fixtures & fictional nodes) | Yes | Yes (`realCatalog.test.ts`, `demoCatalog.test.ts`, `campaignPlanner.test.ts`) | **Verified** (`workbench-features.spec.ts`, `node-studio-and-campaign.spec.ts`) | **Verified** on `https://wavehunter-preview.pages.dev` | Strictly separated; see Section 4 for Campaign Planner demo limitation |
| 12 | No misleading claims about peer-attested publishers or synthetic preview nodes | Yes (PR #28 hardened `live_oaw_peer_attested` & synthetic preview notices) | Yes (`campaignPlanner.test.ts`, `nodeCompiler.test.ts`) | **Verified** (`node-studio-and-campaign.spec.ts`, `cross-origin-peer.spec.ts`) | **Verified** in deployed `e1f7863` build | Peer-attested remote nodes and synthetic previews carry explicit manual-verification / synthetic-fixture disclaimers |

## 2. Public HTTPS Verification Evidence (Observed 2026-12-23)

Direct HTTP/CORS checks and clean headless Chromium (`159.0.8154.58`, viewport `1440x900`) verification were executed against the live Cloudflare Pages origins for `main` commit `e1f786393cea2cba56efffb3b80a5feb4361b8aa`:

- **`https://wavehunter-preview.pages.dev`**
  - `GET /` -> HTTP `200`, `text/html; charset=utf-8`, no redirect.
  - `GET /deployment.json` -> HTTP `200`, `{"commit":"e1f786393cea2cba56efffb3b80a5feb4361b8aa","branch":"main"}`.
  - `GET /agent-manifest.json` -> HTTP `200`, `application/json`, `Access-Control-Allow-Origin: *`.
  - `GET /wave_hunter.network.json` -> HTTP `200`, `application/json`.
  - Clean Chromium load: title `WaveHunter — Literary Opportunity Discovery`, enforcing `<meta http-equiv="Content-Security-Policy">` present (`default-src 'none'; script-src 'self'; ...`), **0 CSP violations**, **0 console errors**, **0 page errors**.
- **`https://wh-lantern-grove-preview.pages.dev`**
  - `deployment.json` matches `e1f786393cea2cba56efffb3b80a5feb4361b8aa` on `main`.
  - `agent-manifest.json`, `fictional_publisher.network.json`, `guidelines.json`: all HTTP `200`, `application/json; charset=utf-8`, `ACAO: *`; `guidelines.json` confirms `synthetic: true`, `publication.fictional: true`.
- **`https://wh-briarwood-preview.pages.dev`**
  - `deployment.json` matches `e1f786393cea2cba56efffb3b80a5feb4361b8aa` on `main`.
  - `agent-manifest.json`, `briarwood_speculative.network.json`, `guidelines.json`: all HTTP `200`, `application/json; charset=utf-8`, `ACAO: *`; `synthetic: true`, `publication.fictional: true`.
- **`https://wh-copper-harbor-preview.pages.dev`**
  - `deployment.json` matches `e1f786393cea2cba56efffb3b80a5feb4361b8aa` on `main`.
  - `agent-manifest.json`, `copper_harbor_poetry.network.json`, `guidelines.json`: all HTTP `200`, `application/json; charset=utf-8`, `ACAO: *`; `synthetic: true`, `publication.fictional: true`.

## 3. External Blocker — Funded No-Key Default Inference Router (Issue #1)

- **Observed live probe (2026-12-23)**: Sending an unauthenticated `POST https://api.otari.ai/api/v1/chat/completions` (from `Origin: https://wavehunter-preview.pages.dev`) returned:
  - **HTTP `401`** (`Access-Control-Allow-Origin: *`)
  - Body: `{"detail":"Missing Otari-Key, Authorization, or x-api-key header","error":{"message":"Missing Otari-Key, Authorization, or x-api-key header","type":"authentication_error",...}}`
- **Impact**: Issue #1 remains **OPEN** and Issue #5's public-access testing criterion is **NOT yet complete** for judge runs without BYOK credentials.
- **Exact maintainer action required**:
  1. Provision a server-side OpenAI-compatible inference proxy (e.g., Cloudflare Worker) holding the provider API key strictly in server-side secrets (never in browser code).
  2. Enforce CORS for `https://wavehunter-preview.pages.dev`, per-IP rate limiting, model allowlisting, and a hard server-side spending cap covering the judging window through **2027-01-18 17:00 Pacific (2027-01-19 09:00 Taiwan)**.
  3. Update `public/agent-manifest.json` (`llm_router.base_url`) to point to that funded proxy URL, redeploy, and verify an unauthenticated clean-browser run on `https://wavehunter-preview.pages.dev` without entering any BYOK key.

## 4. Fictional-Only Demo Limitation: Campaign Planner & Scheduler Tab

- **Architectural finding**: Programmatic real-publisher leakage checks against all 25 real records in `src/data/realCatalog.ts` confirmed that **both** panels mounted on the `Scheduler` tab (`tab-scheduler`) render real publisher records even when `catalogSource === 'synthetic'`:
  1. `CampaignPlannerPanel` (`src/components/CampaignPlannerPanel.tsx`) always receives `mergeCampaignSources({ builtInReal, customReal, liveRecords })`, which merges all 25 real publishers and explicitly excludes synthetic live OAW records (`excludedSyntheticLive`).
  2. `SchedulerPanel` (`src/components/SchedulerPanel.tsx`) receives `checkableEntries = [...realEntries, ...liveEntries, ...demoEntries]` from `src/App.tsx`, which includes all 25 real publisher entries.
- **Compliance action taken**: In strict accordance with the competition's fictional-only rule and repository integrity constraints, we did **not** weaken `sourceMerge.ts`, did **not** modify application code, did **not** relabel real publishers as fictional, and excluded the entire `Scheduler` tab (`CampaignPlannerPanel` and `SchedulerPanel`) from all competition screenshots and video footage. Every captured screenshot was programmatically verified against all 48 real publisher/title tokens with **0 leaks**.
- **Smallest isolated demo-only proposal for maintainer approval** (if you want scheduling / campaign planning shown in a future fictional-only video):
  - Keep `mergeCampaignSources` and production real-catalog behavior 100% unchanged.
  - Pass `activeSourceEntries` (instead of `checkableEntries`) to `SchedulerPanel` when `catalogSource === 'synthetic'`, and optionally add an explicit opt-in `Fictional Demo Sandbox` mode to `CampaignPlannerPanel` strictly gated to `catalogSource === 'synthetic'` that renders a prominent synthetic-only banner, feeds only `demoCatalog.opportunities` (never `realCatalog`), and disables Tracker writes so synthetic fixtures can never enter real submission logs.

## 4b. Visual Asset Environment Disclosure (Local Test Router vs. Public HTTPS)

- All 7 screenshots in `submission/assets/screenshots/` and the `106.00s` browser video captures (`wavehunter-demo-draft-no-narration.mp4` and `wavehunter-demo-preview-synthetic-voice.mp4`) were captured against the **local multi-origin production Vite build** (`http://localhost:4173`) with local fictional publisher origins (`:4611`, `:4614`, `:4615`) and the **deterministic local test LLM router** (`http://localhost:4612/v1`).
- In `02-agent-network-delegation.png`, the untouched upstream `nsDeploy` runtime (`public/runtime/ui.js:468`) renders `● real LLM (alibaba/qwen3.8-flash)` whenever an HTTP router returns a non-mock response echoing `llm_config.model_name`. No online cloud LLM service was contacted during capture; all inference requests went strictly to `http://localhost:4612/v1`.

## 5. Remaining Human-Only Steps Before Submission Deadline

Deadline: **2027-01-11 08:00 Pacific (2027-01-12 00:00 Taiwan)**. Judging ends: **2027-01-18 17:00 Pacific (2027-01-19 09:00 Taiwan)**.

1. **Resolve Issue #1**: Provision and verify the funded no-key default inference router with server-side spending cap.
2. **Record entrant narration**: Record human voiceover following `submission/VIDEO_SCRIPT.md` and mux it onto the browser capture (`submission/assets/video/README.md`), verifying final duration `< 120s`.
3. **Publish YouTube video**: Upload the final narrated video to YouTube and verify public visibility.
4. **Submit official competition entry**: Fill out the Devpost submission form using `submission/DESCRIPTION.md`, `submission/DESCRIPTION_SHORT.md`, `submission/assets/screenshots/`, the public HTTPS URL, and the YouTube URL before the deadline.
