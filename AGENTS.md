# Agent Instructions

## Mission

Build WaveHunter as an evidence-based submission-rules checker for English fiction and poetry. The challenge priority is a working Open Agentic Web implementation first, deterministic eligibility and scheduling second, publisher-node tooling and UI polish third.

## Hard rules

- **Conformance first:** follow the pinned Open Agentic Web MVP Profile 0.2 and use the official nsDeploy browser runtime without rewriting it.
- **Evidence for facts:** never invent publisher rules, dates, fees, rights, AI policies, or response times. Material results need an official source, short excerpt, and verification timestamp; stale or conflicting evidence is unknown.
- **Manuscript privacy:** manuscript text stays in the browser. Never put it in MCP arguments, peer requests, logs, analytics, or remote storage. Compute word count locally.
- **Do not expand scope:** no accounts, Career Memory, manuscript analysis, form filling, automatic submission, database, queue, Redis, Kafka, or microservices for this challenge MVP.
- Use strict TypeScript and no any in WaveHunter-owned code. Keep upstream runtime code untouched and outside application type-check/lint scopes.
- Obtain user approval before contacting a third-party origin or discovering/calling a third-party MCP service.
- Keep repository artifacts and GitHub communication in English; maintainer progress reports may be Chinese.
- Do not add or change the repository license without explicit maintainer approval.

Prefer the smallest working implementation. Validate untrusted data at boundaries. Preserve upstream licenses/notices when reusing code. Never claim a test, compatibility result, or deployment succeeded unless it was actually observed.
