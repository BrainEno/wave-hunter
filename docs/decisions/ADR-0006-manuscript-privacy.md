# ADR-0006: Keep Manuscript Text in the Browser

- Status: Accepted for challenge MVP
- Date: 2026-12-17

## Context

Writers may not want unpublished work sent to an LLM provider, publisher, or another agent. Profile 0.2 denies private-context fields across network boundaries by default, but ordinary delegated request text is not automatically treated as private context.

## Decision

Do not upload or transmit manuscript bodies. Calculate word count in the browser. Never include manuscript text or excerpts in MCP arguments, peer requests, prompts, logs, analytics, traces, or remote storage. Send only minimum user-approved metadata.

BYOK credentials stay in the caller browser and go only to the selected router. A peer inherits the caller's router and cannot receive the key or override the route. Provide a site-funded default router for judges, with provider credentials held server-side and protected by rate limits and a hard spending cap. Minimize third-party scripts and use a restrictive CSP.

## Consequences

No manuscript-content analysis in the MVP. Qualification works from word count and other user-approved metadata. Verify the privacy boundary with synthetic sentinels and network inspection.
