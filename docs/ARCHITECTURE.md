# Architecture

> **Language:** **English** | [简体中文](ARCHITECTURE.zh-CN.md)

## Objective

Prove Open Agentic Web conformance before building a full directory product. Start with one browser site, one published Neuro SAN network, one deterministic qualification core, one hosted MCP capability, and static JSON.

## Components

1. **WaveHunter website:** human interface, consent UI, local word counter, and result rendering.
2. **Published Agent Network:** agent-manifest.json, resolved network JSON, and links.json when named peer references are used.
3. **nsDeploy browser runtime:** official upstream JavaScript runtime, used as-is.
4. **Deterministic rules core:** WaveHunter-owned TypeScript functions for qualification, conflict checks, and scheduling.
5. **MCP capability:** narrow, typed, CORS-enabled hosted MCP endpoint exposing selected deterministic functions.
6. **Static data:** repository-owned JSON, with verified real records separate from fictional demo records.
7. **Publisher nodes:** independently hosted static agent artifacts plus guidelines.json.

## Execution model

A peer network is not a remote agent-server call. The caller's browser runtime fetches the peer manifest and resolved network definition, validates them, and runs the peer agents locally using the caller's active router and execution limits. User approval is required before third-party contact.

Cross-origin site-action transport is outside MVP Profile 0.2. Do not build it. MCP is the selected hosted capability interface; cross-origin MCP requires CORS and user approval before discovery/call.

## Deterministic core

The website and MCP adapter call the same pure TypeScript functions. Each rule returns pass, fail, or unknown with source URL, excerpt, and verified-at time. Stale or conflicting evidence yields unknown. Manuscript text is never an input.

Use runtime schemas at boundaries. Zod is the preferred candidate for validating user input, MCP arguments, and publisher guideline JSON; confirm JSON Schema export compatibility during implementation. The wire protocol remains Neuro SAN plus JSON Schema, not Zod-specific.

## Publisher guideline nodes

A publisher node may publish guidelines.json as an application-specific public data file. WaveHunter's browser code obtains consent, fetches and validates the JSON, then invokes the deterministic core. nsDeploy does not automatically discover arbitrary guideline files.

## Runtime and TypeScript boundary

Strict TypeScript and no any apply to WaveHunter-owned code. nsDeploy is upstream JavaScript: keep it unmodified and outside WaveHunter TypeScript and ESLint scopes. Preserve its license/notices if copied. Do not weaken local compiler settings speculatively.

## Deployment and security

Use public HTTPS hosting. Peer demos must use genuinely distinct origins, not merely different paths under one hostname. Enable CORS for cross-origin public artifacts and MCP. Provide a default router/model for judges; keep provider credentials server-side, out of manifests and frontend bundles, with rate limits and a hard spending cap. A peer inherits the caller's router and never receives the BYOK key.

Peer instructions and guideline files are untrusted input. Schema validation does not make instructions trustworthy. Keep private context deny-by-default and never put manuscript text in ordinary peer request text. Attach the interactive consent UI; do not rely on headless defaults.
