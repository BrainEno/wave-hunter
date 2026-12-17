# ADR-0003: Require Human Approval for Consequential Actions

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Submission workflows may involve unpublished work, fees, rights grants, exclusivity, and legally meaningful declarations.

## Decision

Agents may research, prepare, and stage actions, but must obtain explicit creator approval before final submission, payment, accepting rights terms, sharing manuscripts with third parties, or withdrawing work.

## Consequences

- The UI and API must model pending confirmation states.
- Consequential actions must not be triggered by implicit consent or retries.
- Audit events should record the confirmation without unnecessarily retaining creative content.
