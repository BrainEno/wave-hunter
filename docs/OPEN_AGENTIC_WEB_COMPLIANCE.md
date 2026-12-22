# Open Agentic Web Compliance Checklist

## Normative references

- Challenge rules: https://cognizant-agenticweb.devpost.com/rules
- Normative specification snapshot: [MVP Profile 0.2, commit fd872b9221aeb8ff762b75a5badbf84b23c133cc](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- Reference runtime: https://github.com/cognizant-ai-lab/nsdeploy
- Challenge overview: https://cognizant-agenticweb.devpost.com/

The submission period began 2026-11-11 20:00 Pacific Time. The latest commit to the spec file before that time was fd872b9 (2026-11-10 15:50:31 UTC), MVP Profile 0.2 dated 2026-11-06. The current official main-branch document later became Profile 0.3; do not use it as the normative snapshot unless rules are amended.

Status values distinguish verification layers explicitly:
- **Implemented in source**: present in the repository codebase and static artifacts.
- **Covered by automated tests**: covered by Vitest/Ajv unit and schema tests (`pnpm test`, `pnpm nodes:check`).
- **Verified in real browser (local multi-origin)**: demonstrated in headless Chromium (`pnpm test:browser`) across six distinct localhost HTTP origins (`:4173`, `:4611`, `:4612`, `:4613`, `:4614`, `:4615`).
- **Verified on public HTTPS**: demonstrated on publicly reachable HTTPS origins in a clean browser.
- **Blocked (external infrastructure)**: waiting on maintainer hosting credentials, funded default router quota, or submission packaging.

A passing unit test never marks a Profile 0.2 browser requirement as Verified on public HTTPS.

## Formal challenge requirements

| Requirement | Source | Verification | Status |
| --- | --- | --- | --- |
| Public project works in a current browser | Rules §4 Project Requirements | Test public HTTPS URL in clean browser sessions and record browser/version | Blocked (public HTTPS hosting pending) |
| Public conforming JSON network description | Rules §4 Submission Requirements; Profile 0.2 §§2–3 | Fetch manifest/network JSON and validate Neuro SAN model/profile | Verified in real browser (local multi-origin); public HTTPS pending |
| Browser runtime and interaction interface | Rules §4 Submission Requirements; Profile 0.2 §3 | Load deployed page and execute vendored nsDeploy runtime in browser | Verified in real browser (local multi-origin); public HTTPS pending |
| Network interacts with website, another agentic site, or is called by another site | Rules §4 Submission Requirements | Demonstrate repeatable local action + cross-origin peer interaction | Verified in real browser (local multi-origin); public HTTPS pending |
| Optional LLM/key configuration UI | Rules §4 Submission Requirements | Test router/key selection via nsDeploy settings | Verified in real browser (local multi-origin) |
| Text description, video under 2 minutes, browser footage, entrant explanation, public YouTube link, screenshots | Rules §4 Submission Requirements | Check submission fields, public video visibility, and duration below 120 seconds | Not started |
| No third-party trademarks/copyrighted material in video without permission | Rules §4 Submission Requirements | Review all visual/audio assets; use fictional publisher names and original/cleared assets | Not started |
| English submission materials or required translations | Rules §4 Language Requirements | Review text, video translation/subtitles, and test instructions | In progress (docs/PR in English) |
| Free, unrestricted testing access through judging end (2027-01-18 17:00 Pacific) | Rules §4 Testing | Test no paywall/login gate; keep hosting and inference quota available | Blocked (public HTTPS hosting & funded router pending) |
| Project is original work and entrant owns all rights; third-party SDK/API/data use is authorized | Rules §4 Project Requirements and Submission Ownership; Rules §7 | Audit source, dependencies, data, assets, and licenses; preserve upstream Apache-2.0 notice | In progress (upstream notices preserved; no project LICENSE added without approval) |
| If project pre-existed submission period, explain significant updates | Rules §4 New & Existing | Compare pre-period artifacts and commit history | Not applicable (repo created 2026-12-17) |

## Profile 0.2 interoperability checks

| Requirement | Source | Concrete verification evidence | Status |
| --- | --- | --- | --- |
| Publish a two-agent network and manifest on ordinary HTTPS hosting | §6; §§2–3 | `public/wave_hunter.network.json` (`wave_hunter_assistant` + `publisher_evidence_normalizer`), `public/agent-manifest.json`; verified in `src/agent/agentNetwork.test.ts` and Chromium (`pnpm test:browser`) | Verified in real browser (local multi-origin); public HTTPS blocked (maintainer deploy) |
| Run in browser using published default router/model | §§4, 6 | Manifest declares default router/model; no funded no-key public router verified in repo | Blocked (external default router credentials/quota pending) |
| If BYOK is offered, demonstrate selected router/key path | §§4, 6 | `tests/browser/specs/cross-origin-peer.spec.ts`: synthetic BYOK key reaches only `:4612` router `Authorization` header | Verified in real browser (local multi-origin) |
| Call an internal agent and one grounded MCP capability or registered local site action | §§3.1, 6 | `tests/browser/specs/internal-delegation-and-capabilities.spec.ts` & `local-action-receipt.spec.ts`: real nsDeploy trace verifies `wave_hunter_assistant` -> `publisher_evidence_normalizer` delegation and CRUSE-confirmed `search_opportunities` + `check_eligibility` receipts | Verified in real browser (local multi-origin) |
| After approval, load exact named network from second origin and run locally | §§3.2, 3.4, 6 | `tests/browser/specs/cross-origin-peer.spec.ts` & `multi-node-writer-workflow.spec.ts`: distinct origins `:4611` (`fictional_publisher`), `:4614` (`briarwood_speculative`), `:4615` (`copper_harbor_poetry`) loaded after explicit consent and executed in caller tab `:4173` | Verified in real browser (local multi-origin); public HTTPS blocked (maintainer deploy) |
| Peer never receives key and cannot change caller router | §4 | `tests/browser/specs/cross-origin-peer.spec.ts` & `security-boundaries.spec.ts`: Briarwood rogue `llm_router` ignored; BYOK key never sent to peer origins or URLs | Verified in real browser (local multi-origin) |
| Private context absent at peer unless explicitly allowed | §§5–6 | `tests/browser/specs/security-boundaries.spec.ts`: unique sentinel `WAVEHUNTER_PRIVATE_SENTINEL_9f4a2c8e` in `slyData` verified absent from peer requests, remote agent router prompts, UI result, and audit log | Verified in real browser (local multi-origin) |
| Invalid network, cycle, over-budget request, and denied origin stop with visible errors | §§3.1, 5–6 | `tests/browser/specs/security-boundaries.spec.ts`, `consent-flow.spec.ts`, `protocol-failures.spec.ts`: invalid network, missing agent ref, circular composition, budget exhaustion, and denied origin all fail closed with visible error and zero fabricated decisions | Verified in real browser (local multi-origin) |
| Third-party origin/purpose shown before contact; new redirect origin triggers new consent | §§3.2, 5 | `tests/browser/specs/consent-flow.spec.ts` & `redirect-security.spec.ts`: origin/purpose shown pre-contact, allow/deny/revoke/identity-swap tested, cross-origin manifest redirect to `:4613` fails closed before attacker is contacted | Verified in real browser (local multi-origin) |
| Cross-origin public artifacts permit browser fetch and carry no caller credentials | §§3.3–3.4 | `tests/browser/specs/cross-origin-peer.spec.ts` & `security-boundaries.spec.ts`: CORS success (`:4611`, `:4614`, `:4615`) with null `authorization`/`cookie` headers, and CORS failure (`cors-block`) fails closed visibly | Verified in real browser (local multi-origin); public HTTPS blocked (maintainer deploy) |

## Verification layers summary

| Verification layer | What is verified today | What remains unverified |
| --- | --- | --- |
| Automated unit & schema tests (`pnpm test`, `pnpm nodes:check`) | 25 curated real literary publisher records (`src/data/realCatalog.test.ts`: 20 `verified`, 3 `needs_review`, 1 `stale`, 1 `disputed`, with fail-closed `needs_review`/`stale`/`disputed` propagation and structured rights normalization for explicit verbatim grants), domain validation, JSON Schemas, deterministic eligibility & scheduling, recursive manuscript privacy, security modules, 4 runtime actions, 2-agent network structure + lossless normalization validation, 3 static publisher nodes | Browser network/CORS/CSP enforcement and funded default router |
| Real-browser multi-origin Playwright suite (`pnpm test:browser`) | Real-catalog discovery/eligibility UI with strict synthetic-fixture separation, vendored `nsdeploy/runtime` execution across 6 distinct localhost origins, internal two-agent delegation, CRUSE-confirmed deterministic actions, explicit consent, router/BYOK isolation, `slyData` sentinel filtering, CORS/redirect/malformed/cycle/budget fail-closed behavior, enforcing CSP | Funded default no-key inference endpoint |
| Public HTTPS deployment (`live-https-smoke.yml`) | Automated per-commit verification across four Cloudflare Pages HTTPS origins (`wavehunter-preview.pages.dev`, `wh-lantern-grove-preview.pages.dev`, `wh-briarwood-preview.pages.dev`, `wh-copper-harbor-preview.pages.dev`): exact commit SHA match, JSON content types, CORS headers, and published network/manifest/`guidelines.json` artifacts | Funded default no-key inference router with server-side spend cap |

## WaveHunter-specific acceptance tests

| Requirement | Reason | Concrete verification evidence | Status |
| --- | --- | --- | --- |
| Deterministic pass/fail/unknown with source URL, excerpt, verified-at | Prevent invented rules | `src/eligibility/engine.test.ts`, `src/data/realCatalog.test.ts`, `src/agent/peerResult.test.ts`, `tests/browser/specs/multi-node-writer-workflow.spec.ts`, `workbench-features.spec.ts` | Verified in real browser |
| UI facts render structured tool results, not model-generated facts | Prevent hallucinated fees/deadlines/policies | `PeerEligibilitySummary` and `EligibilityPanel` render validated `EligibilityReport` directly; verified in `multi-node-writer-workflow.spec.ts` and `workbench-features.spec.ts` | Verified in real browser |
| Manuscript body never leaves browser | Stronger product privacy commitment | `src/agent/coreActions.test.ts`, `tests/browser/specs/workbench-features.spec.ts`, `security-boundaries.spec.ts` (sentinel check) | Verified in real browser |
| Word count is local | No remote content needed for counting | `src/privacy/wordCounter.test.ts`, `tests/browser/specs/workbench-features.spec.ts` | Verified in real browser |
| `guidelines.json` fetch requires consent, schema validation, deterministic check | Publisher-node extension, not spec artifact | `tests/browser/specs/cross-origin-peer.spec.ts`, `consent-flow.spec.ts`, `multi-node-writer-workflow.spec.ts`, `security-boundaries.spec.ts`, `live-https-smoke.yml` | Verified in real browser & Cloudflare Pages HTTPS |
| Scheduler labels conservative assumptions and never invents reply times | Avoid false policy claims | `src/scheduler/scheduler.test.ts`, `src/data/realCatalog.test.ts`, `tests/browser/specs/workbench-features.spec.ts` | Verified in real browser |
| Curated real publisher catalog is strictly separated from synthetic demo fixtures | Avoid misrepresentation | `src/data/realCatalog.ts`, `src/data/realCatalog.test.ts`, `src/data/demoCatalog.test.ts`, `src/publisherNode/generator.test.ts`, `workbench-features.spec.ts` | Verified in real browser |
| Default inference works without judge credentials and has a spending cap | Practical demo/cost requirement | Blocked by external router/credential infrastructure | Blocked (external infrastructure) |

## Timing and submission

- Submission deadline: 2027-01-11 08:00 Pacific = 2027-01-12 00:00 Taiwan.
- Judging ends: 2027-01-18 17:00 Pacific = 2027-01-19 09:00 Taiwan.
- Target freeze: 2027-01-10. Submit before the final deadline.
