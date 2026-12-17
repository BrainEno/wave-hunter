# ADR-0002: Require Field-Level Evidence for Publisher Rules

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Submission windows, fees, rights, AI-use policies, and eligibility rules change. Incorrect or stale information can cause writers to miss opportunities or violate publisher rules.

## Decision

Every material rule must carry an official source URL, a short supporting excerpt, and a verification timestamp. Evidence is tracked at field/rule level where possible. Missing, stale, ambiguous, or conflicting evidence produces unknown rather than a guessed value.

Qualification is a deterministic pass/fail/unknown check, not an editorial-fit score or acceptance prediction.

## Consequences

- Prefer official publisher pages over third-party directories.
- Keep verified real records separate from fictional demo data.
- Fewer reliable records are better than a large unverified catalog.
- Do not scrape or import competitor datasets.
