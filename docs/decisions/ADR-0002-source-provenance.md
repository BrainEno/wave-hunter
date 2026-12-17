# ADR-0002: Source Provenance Is Required for Opportunity Claims

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Submission deadlines, fees, rights, and eligibility rules change. Incorrect or stale listings can cause real harm to writers.

## Decision

Every actionable opportunity must carry an official source URL, verification timestamp, and field-level evidence where practical. Unknown values remain unknown. Conflicts and stale records must be visible.

## Consequences

- Opportunity ingestion must preserve provenance.
- Matching must distinguish verified constraints from missing data.
- The product may initially have fewer listings than large directories.
- Data quality and freshness take priority over raw catalog size.
