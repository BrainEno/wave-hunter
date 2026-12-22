# Open Agentic Web Gap Analysis — WaveHunter

- Review date: 2026-12-22 (updated from 2026-12-17 baseline)
- Repository baseline: `main` at `78f3a25e75df188d7cb953aa10d9f00a393752a3` (PR #16) + interoperability milestone branch `agent/gemini/17-open-agentic-web-interop`
- Normative contest baseline: Open Agentic Web MVP Profile 0.2, pinned upstream commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`
- Scope: audited source, automated unit/schema tests, and real Chromium multi-origin browser tests (`pnpm test:browser`). Public HTTPS deployment and a funded no-key default router remain unverified external infrastructure items.

## Executive assessment

Since the initial 2026-12-17 gap analysis, WaveHunter has resolved all local runtime, two-agent delegation, capability wiring, multi-origin browser interoperability, and browser security-verification gaps:

- **Resolved and verified in real Chromium (`pnpm test:browser`)**:
  1. Genuine two-agent network (`wave_hunter_assistant` -> internal helper `publisher_evidence_normalizer`) verified through the vendored `nsdeploy/runtime` trace and schema validator.
  2. All four deterministic capabilities (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`) registered with the official runtime and declared in `public/agent-manifest.json`, with CRUSE confirmation verified in browser.
  3. Multi-origin cross-origin publisher node loading verified across three distinct local publisher origins (`:4611` Lantern Grove, `:4614` Briarwood Speculative Quarterly, `:4615` Copper Harbor Poetry Review) plus app (`:4173`), LLM router (`:4612`), and attacker (`:4613`).
  4. Full browser security verification: router isolation, BYOK key isolation, unique `slyData` private-context sentinel filtering, consent allow/deny/revoke/identity-swap, redirect fail-closed, CORS fail-closed, malformed/unexpected/unsupported payload rejection, invalid network, missing agent ref, circular composition, and budget exhaustion.
  5. End-to-end speculative-fiction short story writer workflow integrated into `AgentWorkbench` without redesigning the workbench or adding manuscript uploads.

**The remaining competition blockers are external infrastructure and submission packaging, not core runtime code:**
1. **Public HTTPS deployment** of WaveHunter (`dist/`) and 2–3 distinct HTTPS publisher-node origins (`public/fictional-nodes/{lantern-grove,briarwood,copper-harbor}`) — static artifacts and `_headers` templates are ready in `docs/PUBLISHER_NODE_DEPLOYMENT.md`, awaiting maintainer deployment credentials.
2. **Funded default no-key inference router** with server-side spend cap for judges.
3. **Curated live publisher records** (20–30 verified real opportunities kept separate from fictional demo data) and **submission video/screenshots** (<2 minutes).

## Compliance matrix (current status)

| Requirement | Verification layer | Status | Remaining action |
| --- | --- | --- | --- |
| Pin Profile 0.2 commit `fd872b9` | Source & docs | Verified | Keep Profile 0.2 normative baseline |
| Official `nsdeploy/runtime` used as-is (`public/runtime/`) | Source + real Chromium | Verified (local browser) | Verify on public HTTPS deployment |
| Two-agent network + real internal delegation (`publisher_evidence_normalizer`) | Unit + real Chromium (`internal-delegation-and-capabilities.spec.ts`) | Verified (local browser) | Re-verify after public HTTPS deploy |
| Registered deterministic capabilities (`check_eligibility`, `plan_submission_schedule`, `search_opportunities`, `get_opportunity`) | Unit (`runtimeActions.test.ts`) + real Chromium | Verified (local browser) | Re-verify after public HTTPS deploy |
| Multi-origin named peer loading after explicit consent (`:4611`, `:4614`, `:4615`) | Real Chromium (`cross-origin-peer.spec.ts`, `multi-node-writer-workflow.spec.ts`) | Verified (local browser) | Deploy 2–3 distinct public HTTPS origins (`docs/PUBLISHER_NODE_DEPLOYMENT.md`) |
| Router inheritance & BYOK key isolation | Real Chromium (`cross-origin-peer.spec.ts`, `security-boundaries.spec.ts`) | Verified (local browser) | None locally; re-check on public HTTPS |
| Private-context `slyData` filtering (sentinel test) | Real Chromium (`security-boundaries.spec.ts`) | Verified (local browser) | None locally |
| Fail-closed negative cases (CORS, malformed JSON, unexpected fields, unsupported version, invalid network, missing ref, cycle, budget exhaustion, denied origin, redirect hijack) | Real Chromium (`security-boundaries.spec.ts`, `consent-flow.spec.ts`, `redirect-security.spec.ts`, `protocol-failures.spec.ts`) | Verified (local browser) | None locally |
| Public HTTPS website & publisher nodes | Static artifacts prepared | Blocked (maintainer credentials) | Follow `docs/PUBLISHER_NODE_DEPLOYMENT.md` |
| Working default no-key router with spend cap | Config only | Blocked (external infrastructure) | Configure server-side funded route & cap |
| 20–30 manually verified real publisher records | Not started | Pending | Curate from official publisher pages separately from synthetic demo data |
| Submission video (<2 min), screenshots, English description | Not started | Pending | Record real public HTTPS browser workflow |

## Scope guardrails preserved

No Redis, Kafka, database, user accounts, manuscript uploads, manuscript rewriting, automatic submissions, paid hosting dependencies, or edits to vendored `public/runtime/` were introduced. No project `LICENSE` was added without maintainer approval.
