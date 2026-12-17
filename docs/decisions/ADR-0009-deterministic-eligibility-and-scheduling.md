# ADR-0009: Deterministic Eligibility and Submission Scheduling

- **Status:** Accepted
- **Date:** 2026-12-17
- **Decision owners:** WaveHunter maintainers

## Context

Eligibility and submission ordering affect authors' rights, fees, and submission windows. A language model must not infer policy facts, produce acceptance probabilities, or silently treat missing evidence as permission. The first implementation must remain a small, pure TypeScript library, independent of React and remote services, and must not require manuscript text.

## Decision

1. Eligibility is a deterministic rule evaluator. Its public function accepts `unknown`, runtime-validates opportunity, author attributes, evidence records, timestamps, URLs, and options, then returns exactly `pass`, `fail`, or `unknown` per applicable rule.
2. A fact-based pass or fail requires a fresh, verified, official-source assertion whose normalized value matches the validated opportunity record. Missing, stale, disputed, secondary-only, conflicting, or mismatched evidence yields `unknown`.
3. Overall aggregation is fail-dominant: any `fail` means `ineligible`; otherwise all applicable rules must be `pass` to mean `eligible`; every other result is `needs-manual-verification`.
4. AI policy is evaluated only when AI use is `used` or `unknown`; rights are evaluated only when the author supplies rights constraints. The evaluator never receives manuscript content.
5. The scheduler sorts candidates by known closing time, then fee, then stable opportunity id. It respects verified status, fees, budget, deadlines, and simultaneous-submission constraints. When response time is needed to avoid overlap, it requires fresh verified response-time evidence; it never invents a wait duration.
6. Unknown fee, currency mismatch, conditional/unknown simultaneous policy, or missing required evidence excludes an opportunity with an explicit explanation. Unknown close time may be scheduled at the supplied `asOf` instant with a visible conservative assumption; no deadline is invented.
7. Evidence metadata is supplied to these pure functions; these functions do not fetch sources and cannot authenticate a publisher or prove that an excerpt is genuine. Source verification and browser publication remain separate responsibilities.

## Consequences

- All business decisions are reproducible and unit-testable without an LLM, network, database, or UI.
- Evidence freshness and source assertions remain explicit in every conclusion/scheduled item.
- The scheduler is `O(n log n + n*m + n²)` for `n` opportunities and `m` evidence records in this initial implementation (the sequential-scheduling checks scan previously scheduled items). It prioritizes deterministic safety over globally optimal packing or inferred response windows.
- The opportunity data model currently has a closing time but no opening time or structured rights policy. Unknown opening windows cannot be calculated; rights checks require a normalized official evidence record. Those cases remain conservative/manual rather than inferred.
- Local tests establish code behavior only. They do not establish real-world publisher accuracy, nsDeploy compatibility, or Open Agentic Web Profile 0.2 browser conformance.
