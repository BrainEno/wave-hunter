# Open Agentic Web Gap Analysis — WaveHunter

- Review date: 2026-12-22
- Repository baseline: `main` at `69ec9c8` (PR #17 merged) + real-publisher opportunity catalog branch `agent/gemini/18-real-publisher-catalog`
- Normative contest baseline: Open Agentic Web MVP Profile 0.2, pinned upstream commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`
- Scope: audited source, automated unit/schema tests, real Chromium multi-origin browser tests (`pnpm test:browser`), and live Cloudflare Pages HTTPS staging smoke verification (`live-https-smoke.yml`). A funded no-key default inference router and submission video/screenshots remain external items.

## Executive assessment

Since the initial 2026-12-17 gap analysis, WaveHunter has completed its core interoperability runtime, lossless evidence normalization boundary, Cloudflare Pages multi-origin HTTPS staging deployment, and its first curated Real Publisher Opportunity Catalog:

- **Resolved and verified**:
  1. **Curated Real Publisher Opportunity Catalog (`src/data/realCatalog.ts`)**: 25 real English-language literary publications collected directly from official publisher guidelines on 2026-12-22 (20 `verified`, 3 `needs_review`, 1 `stale`, 1 `disputed`), with fail-closed `needs_review`/`stale`/`disputed` propagation, structured rights normalization for explicit verbatim grants (10 verified records; 15 fail closed to `unknown`), strict separation from synthetic demo fixtures (`src/data/demoCatalog.ts`), and integration across Discovery, Eligibility, Scheduler, and registered runtime actions (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`).
  2. Genuine two-agent network (`wave_hunter_assistant` -> internal helper `publisher_evidence_normalizer`) with lossless normalization validation verified through the vendored `nsdeploy/runtime` trace and schema validator.
  3. All four deterministic capabilities (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`) registered with the official runtime and declared in `public/agent-manifest.json`, with CRUSE confirmation verified in browser.
  4. Multi-origin cross-origin publisher node loading verified across three distinct local publisher origins (`:4611`, `:4614`, `:4615`) in Playwright AND deployed across four distinct public HTTPS Cloudflare Pages origins (`wavehunter-preview.pages.dev`, `wh-lantern-grove-preview.pages.dev`, `wh-briarwood-preview.pages.dev`, `wh-copper-harbor-preview.pages.dev`) verified per commit by `live-https-smoke.yml`.
  5. Full browser security verification: router isolation, BYOK key isolation, unique `slyData` private-context sentinel filtering, consent allow/deny/revoke/identity-swap, redirect fail-closed, CORS fail-closed, malformed/unexpected/unsupported payload rejection, invalid network, missing agent ref, circular composition, and budget exhaustion.

**The remaining competition blockers are external infrastructure and submission packaging, not core runtime or catalog code:**
1. **Funded default no-key inference router** with a server-side spending cap for judges.
2. **Submission video (<2 min), screenshots, and Devpost packaging** recorded against the public HTTPS deployment.

## Compliance matrix (current status)

| Requirement | Verification layer | Status | Remaining action |
| --- | --- | --- | --- |
| Pin Profile 0.2 commit `fd872b9` | Source & docs | Verified | Keep Profile 0.2 normative baseline |
| Official `nsdeploy/runtime` used as-is (`public/runtime/`) | Source + real Chromium + Cloudflare Pages | Verified | None |
| Two-agent network + real internal delegation (`publisher_evidence_normalizer`) | Unit + real Chromium (`internal-delegation-and-capabilities.spec.ts`) | Verified | None |
| Registered deterministic capabilities (`check_eligibility`, `plan_submission_schedule`, `search_opportunities`, `get_opportunity`) | Unit (`runtimeActions.test.ts`, `realCatalog.test.ts`) + real Chromium | Verified | None |
| Multi-origin named peer loading after explicit consent (`:4611`, `:4614`, `:4615` + Cloudflare Pages HTTPS origins) | Real Chromium + `live-https-smoke.yml` | Verified | None |
| Router inheritance & BYOK key isolation | Real Chromium (`cross-origin-peer.spec.ts`, `security-boundaries.spec.ts`) | Verified | None |
| Private-context `slyData` filtering (sentinel test) | Real Chromium (`security-boundaries.spec.ts`) | Verified | None |
| Fail-closed negative cases (CORS, malformed JSON, unexpected fields, unsupported version, invalid network, missing ref, cycle, budget exhaustion, denied origin, redirect hijack) | Real Chromium (`security-boundaries.spec.ts`, `consent-flow.spec.ts`, `redirect-security.spec.ts`, `protocol-failures.spec.ts`) | Verified | None |
| Public HTTPS website & 3 distinct publisher-node origins | Cloudflare Pages + `live-https-smoke.yml` | Verified | Maintain through judging end (2027-01-18) |
| Working default no-key router with spend cap | Config only | Blocked (external infrastructure) | Configure server-side funded route & cap |
| 20–30 manually verified real publisher records | `src/data/realCatalog.ts` + `src/data/realCatalog.test.ts` + `workbench-features.spec.ts` | Verified (25 real records: 20 `verified`, 3 `needs_review`, 1 `stale`, 1 `disputed`) | Periodic freshness re-verification before submission freeze |
| Submission video (<2 min), screenshots, English description | Not started | Pending | Record real public HTTPS browser workflow |

## Scope guardrails preserved

No Redis, Kafka, database, user accounts, manuscript uploads, manuscript rewriting, automatic submissions, paid hosting dependencies, or edits to vendored `public/runtime/` were introduced. No project `LICENSE` was added without maintainer approval.
