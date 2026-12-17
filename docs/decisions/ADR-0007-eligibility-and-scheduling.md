# ADR-0007: Evidence-Backed Eligibility and Scheduling

- Status: Accepted for challenge MVP
- Date: 2026-12-17

## Context

The original proposal included editorial-fit reasoning and manuscript analysis. That scope is difficult to verify and may alienate writers who oppose AI involvement in creative work.

## Decision

WaveHunter reads and checks submission rules; it does not judge, analyze, edit, rewrite, or generate the work. Replace "matching" and "editorial fit" with "eligibility and conflict check."

Qualification is deterministic and three-valued: pass, fail, unknown. Every material result includes official source URL, short excerpt, and verification timestamp. Stale or conflicting evidence returns unknown. Do not estimate acceptance probability.

The scheduler uses only evidenced open windows, simultaneous-submission rules, fees, budgets, and response times. Unknown simultaneous-submission policy may use a conservative assumption only if labeled as an assumption. Unknown response times remain unknown.

## Consequences

No theme, style, narrative, voice, literary-merit analysis, or manuscript text is needed. The initial product is smaller and easier to validate.
