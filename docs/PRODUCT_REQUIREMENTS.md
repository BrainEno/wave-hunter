# Product Requirements

> **Language:** **English** | [简体中文](PRODUCT_REQUIREMENTS.zh-CN.md)

## Release objective

Deliver a publicly accessible, minimum-conforming Open Agentic Web site first, then add a small evidence-backed rules checker and scheduler for English-language fiction and poetry.

## Stage 1 — Conforming Agentic Web skeleton

- Public HTTPS site that works in a current browser.
- Publish agent-manifest.json and resolved network JSON following the Neuro SAN Agent Network data model.
- Publish links.json when named peer links are used.
- Use the official nsDeploy browser runtime as-is.
- Include at least two agents, an internal-agent call, and one grounded MCP capability or registered local site action.
- Run with a site-provided default router/model so judges need no key. BYOK is optional; if offered, demonstrate it.
- After user approval, load an exact named network from a second origin and run it in the caller's browser.
- Demonstrate router/key isolation, private-context filtering, and visible fail-closed errors.

## Stage 2 — Deterministic eligibility and conflict checks

Users provide only required metadata such as genre, language, word count, and publication status. Word count is computed locally; manuscript text is never sent.

Each constraint returns:
- **pass** — current official evidence establishes compliance.
- **fail** — current official evidence establishes a violation.
- **unknown** — evidence is missing, stale, ambiguous, or conflicting.

Each material result includes official source URL, short excerpt, verification timestamp, and concise reason. The UI renders facts from structured results, not model-authored prose.

## Stage 3 — Submission scheduler

Use simultaneous-submission policies, open windows, fees/budget, and response times only when supported by evidence. Unknown simultaneous-submission policy may trigger a conservative scheduling assumption, visibly labeled as an assumption. Unknown response times remain unknown.

## Stage 4 — Publisher nodes and interface polish

Generate static publisher artifacts from structured guideline records. A node may publish standard manifest/network files and an application-specific CORS-enabled guidelines.json. WaveHunter fetches guidelines.json in its own browser code after consent, validates it, and runs deterministic checks. This is separate from the peer-network loader.

Use two or three clearly fictional publishers on distinct origins. Polish the UI only after the protocol and evidence workflow work end to end.

## Data and privacy

Real records, if included, must be manually verified against official publisher pages and stored separately from fictional demo records. The initial data target is 20–30 records, but volume must not delay conformance.

Never send manuscript text in MCP arguments, peer requests, prompts, logs, analytics, or remote storage. Send only minimum user-approved metadata. Keep provider keys server-side for default inference and cap spending.

## Non-goals

No accounts, Career Memory, manuscript upload, deep analysis, rewriting, cover-letter generation, form filling, automatic submission, payment, rights acceptance, withdrawal, persistent tracking, database, queue, Redis, Kafka, or microservices.
