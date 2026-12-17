# ADR-0005: Deterministic Qualification Core and MCP

- Status: Accepted for challenge MVP
- Date: 2026-12-17

## Context

Publisher rules are factual constraints, not editorial judgments. Model-generated summaries can hallucinate or alter factual fields. Profile 0.2 supports MCP as a baseline tool interface and its Section 6 requires one grounded MCP capability or registered local site action. Cross-origin site-action transport is outside the minimum profile.

## Decision

Implement pure WaveHunter-owned TypeScript functions for qualification, conflict checks, and scheduling. The website and MCP adapter call the same core. Each constraint returns pass, fail, or unknown with official source URL, short excerpt, and verification timestamp. Stale, missing, or conflicting evidence yields unknown.

Expose a narrow typed MCP service for the first hosted capability. Enable CORS for required browser origins, obtain user approval before third-party MCP discovery/calls, and validate arguments server-side. CORS is not authorization. MCP arguments must never contain manuscript text.

Use a runtime schema library at boundaries. Zod is the preferred candidate, subject to confirming JSON Schema export compatibility. The wire contract remains Neuro SAN plus JSON Schema, not Zod-specific.

## Consequences

The LLM may parse a user's request or explain a result, but it cannot authoritatively set factual statuses, dates, fees, or policies. A same-origin registered site action remains an acceptable simpler alternative if it materially accelerates the first demo; no cross-origin action bridge is required.
