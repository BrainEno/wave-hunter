# Open Agentic Web Compliance Checklist

## Normative references

- Challenge rules: https://cognizant-agenticweb.devpost.com/rules
- Normative specification snapshot: [MVP Profile 0.2, commit fd872b9221aeb8ff762b75a5badbf84b23c133cc](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- Reference runtime: https://github.com/cognizant-ai-lab/nsdeploy
- Challenge overview: https://cognizant-agenticweb.devpost.com/

The submission period began 2026-11-11 20:00 Pacific Time. The latest commit to the spec file before that time was fd872b9 (2026-11-10 15:50:31 UTC), MVP Profile 0.2 dated 2026-11-06. The current official main-branch document later became Profile 0.3; do not use it as the normative snapshot unless rules are amended.

Status values: Not started, In progress, Verified, Blocked, Not applicable. Documentation alone is not proof of conformance. Local contract tests and JSON Schema checks are not evidence of browser interoperability or Profile 0.2 conformance.

## Formal challenge requirements

| Requirement | Source | Verification | Status |
| --- | --- | --- | --- |
| Public project works in a current browser | Rules §4 Project Requirements | Test public URL in clean browser sessions and record browser/version | Not started |
| Public conforming JSON network description | Rules §4 Submission Requirements; Profile 0.2 §§2–3 | Fetch manifest/network JSON and validate Neuro SAN model/profile | Not started |
| Browser runtime and interaction interface | Rules §4 Submission Requirements; Profile 0.2 §3 | Load deployed page and execute network in browser | Not started |
| Network interacts with website, another agentic site, or is called by another site | Rules §4 Submission Requirements | Demonstrate one repeatable real interaction | Not started |
| Optional LLM/key configuration UI | Rules §4 Submission Requirements | If offered, test router/key selection; optional in rules | Not started |
| Text description, video under 2 minutes, browser footage, entrant explanation, public YouTube link, screenshots | Rules §4 Submission Requirements | Check submission fields, public video visibility, and duration below 120 seconds | Not started |
| No third-party trademarks/copyrighted material in video without permission | Rules §4 Submission Requirements | Review all visual/audio assets; use fictional publisher names and original/cleared assets | Not started |
| English submission materials or required translations | Rules §4 Language Requirements | Review text, video translation/subtitles, and test instructions | Not started |
| Free, unrestricted testing access through judging end (2027-01-18 17:00 Pacific) | Rules §4 Testing | Test no paywall/login gate; keep hosting and inference quota available | Not started |
| Project is original work and entrant owns all rights; third-party SDK/API/data use is authorized | Rules §4 Project Requirements and Submission Ownership; Rules §7 | Audit source, dependencies, data, assets, and licenses; preserve third-party notices | Not started |
| If project pre-existed submission period, explain significant updates | Rules §4 New & Existing | Compare pre-period artifacts and commit history; explain material changes if applicable | Not started |

## Profile 0.2 interoperability checks

| Requirement | Source | Verification | Status |
| --- | --- | --- | --- |
| Publish a two-agent network and manifest on ordinary HTTPS hosting | §6; §§2–3 | `public/wave_hunter.network.json` (wave_hunter_assistant → opportunity_lookup_agent) + `public/agent-manifest.json` validated by `validateAgentManifest`/`validateAgentNetworkDefinition` unit tests | Verified (local) |
| Run in browser using published default router/model | §§4, 6 | `llm_router.mock:true` → deterministic `browser://mock` router (no network, no key); `src/oaw/security.test.ts` proves selection | Verified (unit); browser boot delivered |
| If BYOK is offered, demonstrate selected router/key path | §§4, 6 | `selectTopRouter` upgrades only the top router to BYOK; `selectPeerRouter` inherits caller router without key; both pinned in `src/oaw/security.test.ts` | Verified (unit) |
| Call an internal agent and one grounded MCP capability or registered local site action | §§3.1, 6 | `search_opportunities`/`get_opportunity`/`check_eligibility` registered via `public/site-actions.js`; internal delegation wired in network JSON; `src/oaw/siteActions.test.ts` drives real catalog | Verified (unit); runtime wiring delivered |
| After approval, load exact named network from second origin and run locally | §§3.2, 3.4, 6 | `public/peer/` is a self-contained second-origin bundle; runtime defers fetch-and-run until consent; `manifestAllowsPeer` policy pinned in tests | Implemented; browser execution not run (no browser in sandbox) |
| Peer never receives key and cannot change caller router | §4 | `selectPeerRouter` returns caller router only, no credential field; pinned in `src/oaw/security.test.ts` | Verified (unit) |
| Private context absent at peer unless explicitly allowed | §§5–6 | `filterSlyData`/`redactSlyData`/`allowedDownstreamSly`/`allowedUpstreamSly` pinned in `src/oaw/security.test.ts` | Verified (unit) |
| Invalid network, cycle, over-budget request, and denied origin stop with visible errors | §§3.1, 5–6 | Fail-closed: real key without provider route throws; no caller router for peer throws; non-http(s) peer target rejected; all pinned in `src/oaw/security.test.ts` | Verified (unit) |
| Third-party origin/purpose shown before contact; new redirect origin triggers new consent | §§3.2, 5 | Runtime defers peer contact until consent; `manifestAllowsPeer` enforces open/closed policy; e2e scenario 12 delivered in `e2e/oaw.spec.ts` | Implemented; browser test not run (no browser) |
| Cross-origin public artifacts permit browser fetch and carry no caller credentials | §§3.3–3.4 | Peer `callerOrigins:["*"]`; `direct_mcp_requires_cors:true`; no credential in peer router inheritance (unit-tested) | Implemented; CORS headers not inspected (no deployed second origin) |

## Local validation boundary

| Verification layer | What this repository can check | What it cannot prove |
| --- | --- | --- |
| Local JSON/TypeScript tests | Required field shapes, supported local manifest/network subset, references supplied to the validator, tool parameter schemas, URL syntax, and deterministic application behavior | That the published artifacts are accepted or executed by nsDeploy or any other official runtime |
| Static hosting checks | Not currently run by the unit-test suite | HTTPS deployment, CORS response headers, cross-origin fetch behavior, redirects, or absence of request credentials |
| Real browser/runtime checks | Not run by local Vitest or Ajv | Consent prompts, peer execution in the caller tab, BYOK key isolation, private-context filtering, runtime budgets, and visible failure behavior |

The manifest/network validators intentionally do not replace the official nsDeploy validator. A passing local JSON Schema test is not a conformance claim. Unit-tested rows are proven deterministically in Node. Browser-execution and deployed-origin rows are marked accordingly: "Verified (unit)" means the logic is pinned by automated tests; rows marked "Implemented" mean the artifact/wiring is delivered and the browser test script is present but could not be executed in this sandbox (no system browser; browser-binary CDN unreachable — see `docs/OAW_RUNTIME_GUIDE.md`).

## WaveHunter-specific acceptance tests

| Requirement | Reason | Verification | Status |
| --- | --- | --- | --- |
| Deterministic pass/fail/unknown with source URL, excerpt, verified-at | Prevent invented rules | Unit tests for current, missing, stale, and conflicting evidence | Not started |
| UI facts render structured tool results, not model-generated facts | Prevent hallucinated fees/deadlines/policies | Component tests with contradictory model text | Not started |
| Manuscript body never leaves browser | Stronger product privacy commitment | Use unique synthetic sentinel; inspect all requests, logs, traces, analytics | Not started |
| Word count is local | No remote content needed for counting | Browser tests and network inspection | Not started |
| guidelines.json fetch requires consent, schema validation, deterministic check | Publisher-node extension, not spec artifact | Two-origin browser test: allow/deny, CORS failure, malformed JSON | Not started |
| Scheduler labels conservative assumptions and never invents reply times | Avoid false policy claims | Unit tests for unknown policy/response time | Not started |
| Fictional demo data is separated from real records | Avoid misrepresentation | Data and UI labeling tests | Not started |
| Default inference works without judge credentials and has a spending cap | Practical demo/cost requirement | Clean browser test; verify server-side cap | Not started |

## Timing and submission

- Submission deadline: 2027-01-11 08:00 Pacific = 2027-01-12 00:00 Taiwan.
- Judging ends: 2027-01-18 17:00 Pacific = 2027-01-19 09:00 Taiwan.
- Target freeze: 2027-01-10. Submit before the final deadline.

## Important distinctions

- Formal rules require a public website; they do not explicitly require the GitHub source repository itself to be public or name a required license. However, the official Devpost overview says "Everything you build is open source." Treat a clearly licensed public repository as a strong event expectation, not a separate formal-rule pass/fail item.
- The GitHub repository was created on 2026-12-17, after the submission period began. That establishes the repository's creation date, not the history of any external prototype or pre-existing assets. If material project work existed elsewhere before 2026-11-11, document significant updates made during the submission period.
- Cross-origin site-action transport is not required by Profile 0.2; it is an extension.
- BYOK is optional. The pinned profile's Section 6 still expects a published default router/model.
- guidelines.json is a WaveHunter extension, not a standard artifact.
- Stage One is a pass/fail conformance gate. Stage Two's four criteria are equally weighted: technology, design, potential impact, and idea quality.
