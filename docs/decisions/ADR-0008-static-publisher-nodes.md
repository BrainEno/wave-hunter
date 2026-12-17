# ADR-0008: Static Publisher Nodes and Guidelines Data

- Status: Provisional — server-side spike passed; live browser integration spike required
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

A throwaway spike was executed (not merged to the repository) to test the
candidate design end to end at the server and data level.

**Method.** Authored a structured `guidelines.json` for one fictional
publication (deadline, word limits, fee, simultaneous-submission policy, AI
policy, rights, source URL, verification timestamp). Generated a Neuro SAN
network definition and `agent-manifest.json` **from the same guidelines data**.
Served the node over HTTP with `Access-Control-Allow-Origin: *`. Fetched
`guidelines.json` cross-origin (with an `Origin` header), asserted the CORS
header, ran a deterministic eligibility function (pure code, no model) returning
`pass`/`fail`/`unknown` with source evidence, and verified the network
definition was generated from the same data.

**Result: 8/8 checks passed.** Verified: (1) the server returns a CORS header
for a cross-origin request; (2) `guidelines.json` is valid, parseable JSON;
(3) deterministic eligibility returns `pass`/`fail`/`unknown`; (4) every result
carries source URL and verification timestamp; (5) the network definition's
front agent exists; (6) the network definition references a `get_guidelines`
site action; (7) the network description is derived from the guidelines
publication name; (8) unknown policies yield `unknown`, not fabricated values.

**Verified vs. not verified.** The spike verified server-side CORS headers,
data shape, and deterministic logic. It did **not** verify live browser CORS
enforcement, a deployed two-origin load, or runtime consent coverage of this
app-specific fetch. Before building the generator, still test: consent gating,
cross-origin fetch in a real browser, CORS denial, malformed JSON, schema
validation, and deterministic rendering. If runtime consent does not cover this
app-specific fetch, use an explicit WaveHunter UI consent gate rather than
modifying nsDeploy.

## Consequences

A static node needs no publisher MCP server. guidelines.json is a WaveHunter extension, not a standard Agentic Web artifact. Do not claim the static data workflow is proven until the browser spike passes.
