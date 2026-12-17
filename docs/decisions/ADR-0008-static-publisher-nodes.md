# ADR-0008: Static Publisher Nodes and Guidelines Data

- Status: Provisional — browser integration spike required
- Date: 2026-12-17

## Context

A publisher may want to host machine-readable submission rules without operating an MCP server. Profile 0.2 supports static agent manifests and resolved network definitions, while WaveHunter needs structured rules for deterministic checks.

## Source-inspection spike

Profile 0.2 defines agent-manifest.json, a resolved Neuro SAN network JSON, and links.json for named peer references. It requires CORS for public artifacts fetched cross-origin. It does not define guidelines.json.

The inspected nsDeploy runtime fetches a peer manifest and the resolved network definition named by that manifest, then composes/runs the peer network in the caller's browser. It does not automatically discover arbitrary publisher data files such as guidelines.json.

A separate browser fetch of a public guidelines.json is compatible with ordinary browser CORS, but it is not part of the peer-network loader. It must be implemented by WaveHunter-owned code, gated by consent, schema-validated, and consumed by the deterministic core.

## Decision

A publisher node may publish standard agent-manifest.json and resolved network JSON, links.json when named peer links are used, and an application-specific guidelines.json. WaveHunter's browser code obtains consent before fetching guidelines.json, validates it, and runs the deterministic qualification core. The agent network and guidelines data are separate resources.

Use two or three clearly fictional publisher nodes on distinct origins. Different paths on one hostname (such as project paths under one GitHub Pages hostname) are not different origins.

## Spike status and next proof

**Source-level compatibility is plausible; runtime/browser integration is not yet verified.** No live two-origin browser spike was executed during this documentation task. Before building the generator, test consent, cross-origin fetch, CORS denial, malformed JSON, schema validation, and deterministic rendering. If runtime consent does not cover this app-specific fetch, use an explicit WaveHunter UI consent gate rather than modifying nsDeploy.

## Consequences

A static node needs no publisher MCP server. guidelines.json is a WaveHunter extension, not a standard Agentic Web artifact. Do not claim the static data workflow is proven until the browser spike passes.
