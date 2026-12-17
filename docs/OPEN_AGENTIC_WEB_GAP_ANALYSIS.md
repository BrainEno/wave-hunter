# Open Agentic Web Gap Analysis — WaveHunter

- Review date: 2026-12-17
- Repository baseline: `main` at `b32f764131e48e29883f81537986745f6dd7225e`
- Reviewed implementation candidates: PR #7 (`58cb41b`), PR #8 (`27a1d33`, stacked on #7), and PR #9 (`c7a1dfe`, independently based on `main`)
- Normative contest baseline: Open Agentic Web MVP Profile 0.2, pinned upstream commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`
- Scope: repository and PR source review. No deployed browser session, live router, or two-origin interoperability test was available during this review.

## Executive assessment

WaveHunter has a coherent, appropriately narrow product concept: source-grounded literary-opportunity discovery, deterministic eligibility checks, conservative scheduling, and browser-local manuscript handling. The implementation candidates show meaningful progress in typed domain modeling, boundary validation, evidence provenance, and deterministic logic.

**The primary competition risk is still end-to-end Agentic Web conformance, not the rules engine.** The repository currently contains a documentation baseline on `main`; the application code is in unmerged PR branches. Those branches publish candidate manifest/network artifacts and define local action handlers, but the reviewed material does not prove that the official nsDeploy browser runtime is integrated and working on a public HTTPS site.

Do not describe WaveHunter as conformant until the observable Profile 0.2 browser checks below have passed.

## Branch and PR state

| Ref | State at review | What it contributes | Review note |
| --- | --- | --- | --- |
| `main` | Current default branch | Architecture, product requirements, pinned specification, compliance checklist, ADRs | Still documentation-only; README's prior status statement is now stale relative to open PRs. |
| PR #7 | Open; based on `main` | Vite/React app, synthetic catalog, filters/detail UI, manifest/network artifacts, local site-action contract | Good application foundation, but explicitly excludes deployed nsDeploy integration and real data. |
| PR #8 | Open; stacked on PR #7; not independently mergeable into `main` without its base | Stronger runtime input validation, JSON Schema/Ajv checks, eligibility engine and scheduler | Do not merge as if it were an independent PR; review together with #7 or rebase/split. |
| PR #9 | Open; independently based on `main` | Eligibility engine and scheduler plus application/domain code | Significant overlap with #7/#8. Choose/reconcile one implementation line; do not merge both blindly. |

The PR descriptions report passing local checks (PR #7: 53 tests; PR #8: 99 tests; PR #9: 143 tests). These are author-reported branch results, not independently rerun in this review and not evidence of browser conformance.

## Compliance matrix

Status meanings:
- **Present in source**: visible in the reviewed branch or documentation.
- **Missing**: the required implementation/artifact is not present in the reviewed candidate.
- **Unverified**: source exists or is claimed, but the required runtime/browser behavior has not been demonstrated.
- **Not yet applicable**: a later-stage product requirement, not a blocker for the first conformance gate.

| Requirement | Evidence in reviewed repository/PRs | Status | Required action |
| --- | --- | --- | --- |
| Pin and follow the specification in force at submission start | Docs correctly pin Profile 0.2 commit `fd872b9` and distinguish later Profile 0.3 | Present in source | Keep the pinned baseline; record any official rule amendment explicitly. |
| Public HTTPS website | No deployment URL or deployment proof in the reviewed PRs | Missing / unverified | Deploy the application and test it in a clean current browser. |
| Public `agent-manifest.json` and resolved network JSON | Candidate files exist under `public/` in PR branches | Present in source; deployment unverified | Publish them at stable HTTPS URLs and validate the exact deployed bytes. |
| Two-agent network and internal delegation | The reviewed network artifact has one front assistant and toolbox/action entries; toolbox entries are not a demonstrated second agent | Missing | Add a genuine second agent node and a repeatable internal-agent delegation test. |
| Official nsDeploy browser runtime used as-is | Architecture docs require it, but PR #7/#8 explicitly exclude runtime integration; no deployed runtime evidence was supplied | Missing | Integrate the official runtime without rewriting it; document version/source and preserve upstream notices. |
| Working default router/model without judge credentials | Manifest/network contain an Otari router URL and model identifier in candidate artifacts | Unverified | Prove a clean browser session can run without a judge-supplied key; verify availability, quota, latency, and server-side spend cap. A URL/model string is not proof of a working route. |
| Internal agent call | No browser/runtime trace or test demonstrating a real internal delegation | Missing / unverified | Add a browser reproduction and captured evidence of a successful internal call. |
| One grounded MCP capability or registered local site action | `src/agent/siteActions.ts` defines typed handlers and schemas; no runtime adapter/registration is demonstrated | Present as library code; runtime integration missing | Wire one action into the actual nsDeploy runtime or provide a CORS-enabled MCP endpoint; demonstrate a real invocation and structured result. |
| Second-origin named peer loading after user consent | Manifest has no peer imports and peer policy is closed; no live two-origin browser test | Missing | Publish a peer network on a genuinely different HTTPS origin; obtain explicit consent and run it locally in the caller tab. |
| Caller router inheritance and BYOK-key isolation | Documented as an architecture/privacy rule; no runtime request inspection evidence | Unverified | Use a synthetic test key and inspect network requests; prove peer cannot receive the key or replace the caller router. |
| Private-context filtering | Strong privacy documentation; no sentinel-based peer test | Unverified | Run a synthetic private-context sentinel test and inspect peer request/trace data. |
| Visible fail-closed errors | Local validators exist for malformed inputs and network structures; runtime cases are not demonstrated | Partially present / unverified | Demonstrate invalid network, composition cycle, over-budget request, denied origin, and redirect-to-new-origin consent behavior in browser. |
| CORS and HTTPS for cross-origin public artifacts | ADR-0008 records a server-side CORS spike, explicitly not a browser test; deployment absent | Partially present / unverified | Test browser CORS success and failure against two real HTTPS origins. |
| Website action declarations / `actions.json` | Candidate manifest declares action names; code has an in-process registry. No standalone `actions.json` is present in the reviewed tree. | Needs protocol verification | Check the pinned Profile 0.2 and exact runtime contract before adding a file. Do not invent an extension format. Regardless of filename, published declarations and runtime-registered action names must match actual callable handlers. |
| Free, public access through judging end | No deployed service, quota, or uptime evidence | Unverified | Keep the demo accessible without paywall/login through 2027-01-18 17:00 Pacific; monitor inference quota and hosting. |
| Submission video under two minutes, screenshots, English description | Checklist and roadmap describe the deliverables; no finished artifacts | Not yet done | Record real browser footage under two minutes and prepare screenshots/description before submission. |
| Originality and third-party rights | No license has been added, consistent with maintainer instruction; dependency/data/asset audit remains | Partially documented | Audit dependencies, data, assets, and upstream notices. Do not add a project LICENSE without maintainer approval. |

## Code review findings

### 1. Strong foundations worth keeping

- The opportunity domain models unknown values explicitly instead of silently inventing deadlines, fees, or policies.
- Boundary validation is treated as a runtime concern rather than trusting TypeScript types alone.
- The eligibility engine is deterministic and separates `pass`, `fail`, and `unknown`; it does not use an LLM to decide eligibility.
- Evidence provenance is carried into rule results, including source URL, excerpt, and retrieval/verification time.
- The scheduler is deterministic and documents conservative handling of unknown simultaneous-submission policies and response times.
- Manuscript text is intentionally excluded from the eligibility core; browser-local word counting and data minimization are sound product constraints.
- Synthetic demo records use reserved `.invalid` source URLs and are visibly separated from verified live data.

### 2. P0 — Conformance blockers

1. **The candidate network is not yet a demonstrated two-agent network.** The current artifact's front assistant delegates to toolbox actions; that is not equivalent to an internal call to a second agent. Add a real helper agent with a narrow responsibility (for example, evidence summarization/normalization) and test the delegation through nsDeploy.
2. **No official runtime integration is present in the reviewed implementation PRs.** A static manifest plus a custom React app does not satisfy the browser-runtime requirement by itself. Integrate the official nsDeploy runtime as-is.
3. **Site actions are defined but not connected.** The local `SITE_ACTIONS` registry is a TypeScript abstraction; it is not proof that nsDeploy can discover and invoke those handlers. Add the actual adapter/registration or a hosted MCP service, with typed input/output and a real browser invocation.
4. **No default inference route has been proven.** Test the configured Otari route from a clean browser with no user key. Ensure the provider credential remains server-side and a hard spending cap is enforced.
5. **No cross-origin peer flow exists yet.** Publish a named peer network on a genuinely distinct origin and demonstrate consent, caller-tab execution, router inheritance, BYOK isolation, and private-context filtering.
6. **No browser-level negative tests exist.** Local schema tests cannot substitute for invalid-network, cycle, budget, denied-origin, CORS, and redirect-consent tests in the official runtime.

### 3. P1 — Product capability and evidence gaps

- The catalog is synthetic only. This is acceptable for early development if clearly labeled, but it does not yet prove the product's practical usefulness. Curate a small, manually verified set from official publisher pages; expand toward the planned 20–30 only after conformance is secured.
- The eligibility engine and scheduler are library code in the candidate PRs, not yet part of a complete user workflow. The reviewed `App.tsx` is still a discovery shell; it does not collect author metadata, display per-rule evidence results, or let a writer inspect the proposed schedule.
- The action search summary is intentionally narrow. Ensure the detailed action returns enough structured evidence for the assistant/UI to report official source URLs, excerpts, verification timestamps, freshness, and unknown reasons without generating facts.
- The current evidence resolver chooses the first evidence entry whose `claimFields` includes a field. Before relying on it for live records, define and test deterministic handling for multiple sources, conflicting official sources, secondary-only evidence, and field-level freshness. A record-level verification status alone may be too coarse for independently updated fields.
- Review deadline equality/time-zone behavior and scheduler ordering with property-based tests. The PR descriptions report invariant tests, but live publisher data will expose edge cases that synthetic fixtures may not cover.
- Keep the scheduler explainable. Its greedy ordering is acceptable for an MVP if the UI exposes exclusions and assumptions; do not market it as globally optimal scheduling.

### 4. P2 — Competition positioning and UX

Slack discussion in `#all-open-agentic-web-challenge` reinforces that judges want a useful agentic website rather than a protocol-only demo. For WaveHunter, the strongest proof is not more protocol scaffolding: it is a writer asking one concrete question, WaveHunter consulting its own deterministic evidence-backed capability, then safely using a publisher's independently hosted peer node to retrieve that publisher's rules and produce an explainable eligibility result.

- Make the two-origin flow visible and repeatable; show which origin is contacted and why before consent.
- Show the provenance behind every material rule result, including unknowns and stale evidence.
- Keep synthetic records unmistakably labeled; never imply that `.invalid` demo sources are live.
- Use the two-minute video to show a complete browser workflow, not slides or terminal output alone.
- Preserve a simple product scope. Do not add Redis, Kafka, accounts, manuscript uploads, automatic submissions, or a cross-origin action bridge to solve the current gaps.

## Recommended order of work

1. **Resolve the implementation branch strategy.** Compare PR #7/#8 against PR #9, select one canonical implementation, and avoid merging overlapping implementations independently. PR #8 is stacked on #7.
2. **Finish Issue #1 first.** Deliver the two-agent network, official nsDeploy runtime, working default router, one real grounded action, and the two-origin consent/peer demonstration. Keep the evidence checklist honest.
3. **Run browser security/conformance tests.** Prove router/key isolation, private-context filtering, CORS, redirect consent, and visible fail-closed errors.
4. **Only then complete Issue #3.** Wire the deterministic engine/scheduler into the actual agent action and UI; curate real publisher data from official sources.
5. **Complete Issue #4.** Generate and deploy fictional publisher nodes on distinct origins, then verify the end-to-end publisher-guidelines workflow.
6. **Package Issue #5.** Record the under-two-minute browser demo and prepare screenshots and English submission text.

## Review limitations

- This is a source/PR review, not a runtime certification.
- PR checks and test counts are taken from the PR descriptions; they were not independently executed in this review.
- No claim is made that the Otari endpoint/model is currently available, that the site is deployed, or that any Profile 0.2 browser check has passed.
- The Slack channel is used as supplementary event guidance. The pinned Profile 0.2 and formal Devpost rules remain the normative sources for pass/fail conformance.
