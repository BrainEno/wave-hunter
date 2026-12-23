# WaveHunter — Competition Description

**Check the rules. Keep the work yours.**

## The Problem

Independent fiction and poetry writers—including non-English writers submitting to English-language literary markets—spend hours deciphering scattered submission pages: word-count limits, reading windows, reading fees in multiple currencies, simultaneous-submission policies, blind-reading requirements, and publication rights. Mistakes are costly: sending a 4,200-word story to a 3,000-word cap wastes fees and months of waiting, while overlooking an exclusive-submission rule can violate a journal's guidelines.

At the same time, many writers strongly oppose uploading unpublished manuscripts to third-party AI services or letting automated tools critique, rewrite, or score creative prose. Writers need trustworthy rule verification and submission logistics—not an AI literary critic.

## Why Open Agentic Web Interoperability Matters

Submission guidelines live across hundreds of independent publisher websites. Scraping them centrally is brittle and frequently goes stale. The Open Agentic Web (MVP Profile 0.2) enables a decentralized alternative: each publisher can publish a static, CORS-enabled `agent-manifest.json`, resolved Neuro SAN network JSON, and structured `guidelines.json` on ordinary HTTPS hosting.

WaveHunter integrates the official `nsDeploy` browser runtime verbatim (`public/runtime/`, Apache-2.0) so the writer's browser—not a centralized backend—runs the agent network and composes peer publisher networks locally after explicit user consent.

## Two-Agent Network and Browser-Side Peer Composition

WaveHunter publishes a conforming two-agent Neuro SAN network (`public/wave_hunter.network.json`) indexed by `public/agent-manifest.json`:

1. **Coordinator & Internal Delegation**: `wave_hunter_assistant` delegates publisher guideline extraction to an internal helper agent (`publisher_evidence_normalizer`), enforced through a lossless provenance validation boundary so source URLs, verbatim excerpts, and timestamps cannot be silently altered or dropped.
2. **Registered Deterministic Browser Actions**: Four typed local site actions (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`) are registered with `nsDeploy` and gated through CRUSE action confirmation.
3. **Consent-Gated Cross-Origin Peer Composition**: Before contacting any third-party publisher origin, WaveHunter displays the exact destination origin and purpose in an interactive consent dialog. Once approved, the caller's browser fetches and runs the peer's exact named network locally. Peers inherit the caller's active LLM router, cannot override routing policy, never receive BYOK credentials, and cannot read private-context (`slyData`) fields unless explicitly allowlisted. Invalid networks, missing agent references, circular compositions, cross-origin redirects, CORS failures, and budget exhaustion all fail closed with visible errors.

## Evidence-Backed Deterministic Eligibility and Conflict Checks

WaveHunter is an evidence-based submission-rules checker—not a manuscript analyzer, AI editor, or automated submitter.

- **Three-Valued Deterministic Qualification (`pass` / `fail` / `unknown`)**: Eligibility checks evaluate concrete constraints (genre, word count, open window, fee, simultaneous submissions) deterministically. Every material result cites an official source URL, short verbatim excerpt, and verification timestamp. Missing, stale, or disputed evidence fails closed to `unknown`.
- **Conservative Scheduling and Conflict Guard**: The submission scheduler and local tracker use only evidenced open windows, simultaneous-submission rules, fees, and documented response times. Unknown or conditional simultaneous-submission policies are never auto-bundled into immediate Wave 1 dispatch, unknown fees are never treated as `$0`, and non-USD fees are never silently summed into USD budgets.

## Separation of Curated Real Data, Fictional Demo Nodes, and Peer-Attested Sources

WaveHunter maintains strict provenance boundaries:

- **Curated Real Catalog (`src/data/realCatalog.ts`)**: 25 real English-language literary publications collected directly from official publisher guidelines (with explicit `verified`, `needs_review`, `stale`, and `disputed` statuses), kept strictly separate from synthetic fixtures.
- **Fictional Interoperability Publisher Nodes**: Three static fictional publisher nodes—*Lantern Grove Review*, *Briarwood Speculative Quarterly*, and *Copper Harbor Poetry*—deployed on separate Cloudflare Pages HTTPS origins to demonstrate multi-origin Open Agentic Web interoperability without using third-party publisher trademarks in demos.
- **Peer-Attested Remote OAW Nodes**: Live remote OAW nodes discovered over the web are explicitly labeled `live_oaw_peer_attested` (never claimed as independently verified publishers) and carry manual identity and endpoint verification warnings.

## Local Manuscript Privacy Model (ADR-0006)

Manuscript text stays strictly in the browser. WaveHunter computes word counts locally in the browser and never transmits manuscript bodies or excerpts in MCP arguments, peer requests, LLM prompts, logs, analytics, traces, or remote storage. There are no user accounts, databases, backend queues, automatic submissions, or automated payment flows.

## Implementation Status and External Infrastructure Dependency

- **Implemented and verified in automated tests and local multi-origin Chromium (`pnpm test`, `pnpm test:browser`)**: Two-agent network, internal delegation, registered deterministic actions, multi-origin peer composition across six localhost origins, explicit consent, router/BYOK isolation, `slyData` private-context sentinel filtering, fail-closed negative cases, enforcing CSP, deterministic eligibility/scheduling, local manuscript privacy, and publisher-node artifact generation.
- **Verified on public HTTPS**: The static WaveHunter web application (`https://wavehunter-preview.pages.dev`) and all three fictional publisher nodes (`https://wh-lantern-grove-preview.pages.dev`, `https://wh-briarwood-preview.pages.dev`, `https://wh-copper-harbor-preview.pages.dev`) are publicly deployed on Cloudflare Pages with valid HTTPS, JSON content types, and CORS headers matching the latest `main` commit.
- **Remaining external infrastructure dependency (Issue #1)**: The manifest's configured default router (`https://api.otari.ai/api/v1`) currently returns HTTP `401` without an API key. A funded no-key default inference router with a server-side spending cap for judges has not yet been provisioned and remains blocked on external maintainer infrastructure; judges cannot run live LLM-routed turns on public HTTPS without supplying a BYOK key until that proxy is deployed.
