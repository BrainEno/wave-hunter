# Peer Communication Security Review (2026-12)

Scope: the agent-to-agent (peer) communication path after PR #10 — the vendored
nsDeploy browser runtime (`public/runtime/`, upstream code, not modifiable) and
WaveHunter's integration layer (`src/agent/`, ours). The review traced the real
execution path of a peer call: `AgentWorkbench.runPeer` → `Engine.runTurn` →
`runner.dispatchToolCall` (consent) → `Engine.resolveRemote` (manifest/HOCON
fetch + compile) → `Session.invoke` → local artifact fetch → eligibility.

## The five most important risks (ordered by severity)

### R1 — Peer artifact fetches silently follow cross-origin redirects (High)

Where: `public/runtime/remote.js` (`fetchManifest`, `fetchText`) and
`public/runtime/sandbox.js` (`_bundleSource`) call bare `fetch(url)` with the
default `redirect: "follow"`; `public/runtime/engine.js` `resolveRemote` checks
its publish-time policy against the **requested** origin only and never verifies
`response.url`.

Why it is a problem: the user consents to origin A, but the content actually
executed (manifest, HOCON, coded-tool bundle) can come from any origin A
redirects to. The consent ledger and trace keep recording origin A, so the
provenance of executed data is falsified, and a `peer_policy.deny_origins`
entry is evadable through a redirect. This has been confirmed by reading the
code path (no test covers it today).

Impact: unconsented third-party content is compiled and run in the page's agent
context under a consented identity; audit records lie about where data came
from.

Plan: enforce an Origin Trust Policy in WaveHunter's integration layer with a
guarded `window.fetch` installed around the runtime: cross-origin requests are
forced to `redirect: "error"` and `credentials: "omit"`, restricted to
explicitly trusted origins (consented peers + the LLM router), verified
post-response (`response.url` origin must equal the request origin), and
size-capped. Verified by unit tests and a real browser test in which the peer
manifest 302-redirects to a third origin and the run must fail closed.

### R2 — Consent grants are origin-wide, unbounded, non-revocable, and default-allow (High)

Where: `public/runtime/engine.js` `Engine.requestConsent` — (a) with no UI hook
attached it returns `"allow"` silently (headless default-allow); (b) `"always"`
is remembered per origin for the engine's lifetime with no expiry; (c) the
consent is keyed by origin only and not bound to a purpose/capability; (d) there
is no revocation API; (e) `resetHistory()` does not clear consent.

Why it is a problem: "the user authorized this peer once" becomes "the page can
contact this origin with any payload forever" (for the engine's lifetime), and a
headless embedding gets silent blanket approval. Nothing ties the grant to what
was actually shown to the user.

Impact: authorization replay across turns; consent that outlives the context in
which it was given; no way for a user to withdraw access.

Plan: WaveHunter `ConsentLedger` installed as the engine's `onConsent`:
explicit per-decision grants (scope `once` — consumed on use — or `session`
with a TTL), purpose and capability kind recorded and displayed, a revoke
control, automatic invalidation when the peer's published identity (brand /
network / front agent) changes, and **default decline** when no UI is attached.
Upstream's internal `"always"` map is never written. Verified by unit tests and
browser tests (decline path, revoke path, grant display).

### R3 — Persisted/programmatic peer links bypass manifest validation and re-arm trust (High)

Where: `public/runtime/engine.js` `resolveLink` — for a stored (`localStorage`)
or pre-set link it skips `_normalizeLinkTarget` (the step that validates the
peer actually publishes the named network), directly adds the origin to
`engine.runtimeAllowedPeers`, and re-persists the link. `AgentWorkbench.runPeer`
reaches the same state by calling `network.setLink(...)` directly. Once an
origin is in `runtimeAllowedPeers`, `manifestAllowsPeer` treats it as allowed
even when the top manifest's mode is `closed`.

Why it is a problem: a stale or attacker-influenced `localStorage` entry (e.g.,
from a previous visit or another tab on the same origin) silently re-arms an
origin on every future page load before any user interaction, and persists
across reloads with no UI or validation on restore.

Impact: persistent cross-origin trust without consent or re-validation; the
published `deny_origins` policy is the only remaining gate upstream.

Plan: `peerLinkPolicy` in the integration layer — sanitize stored
`nsdeploy-link-v1::*` links at boot (remove entries that fail the Origin Trust
Policy, report removals in the audit log) and route every programmatic
`setLink` through `parsePeerNetworkUrl` + policy validation. Layered with R1's
fetch guard, a polluted `runtimeAllowedPeers` still cannot fetch anything
without an active consent grant. Verified by unit tests (adversarial stored
values) and a browser check that a valid flow still works after sanitization.

### R4 — Peer-attested evidence is indistinguishable from locally verified evidence (Medium)

Where: `src/agent/peerResult.ts` validates the artifact structure (good) and the
eligibility engine re-validates every evidence element (good), but the final
report presents `officialSourceUrl` / excerpt strings with no marking that the
whole record came from a remote peer. A misleading peer can cite any URL —
including a real publisher's guidelines page — and the UI renders it like
locally verified provenance. The artifact fetch also has no size cap or
content-type check (`AgentWorkbench.runPeer`).

Why it is a problem: model-generated or remote-authored text becomes
indistinguishable from trusted application state at the presentation boundary.

Impact: a user could treat a fabricated rule as an officially verified one.

Plan: `peerProvenance` — fetch the artifact with explicit origin pinning, JSON
content-type check, size cap and timeout; hash it (SHA-256 via WebCrypto); wrap
the deterministic eligibility result in a stamped report
(`attestation: "peer-attested"`, peer origin, artifact URL, hash, fetch time)
and surface the attestation in the UI. Deterministic evaluation continues to
run only on validated data — the stamp changes trust labeling, not the engine.
Verified by unit tests and the browser interop test.

### R5 — Real-browser interoperability is unproven; CI has no browser job (Medium-High acceptance gap)

Where: `.github/workflows/ci.yml` runs lint/typecheck/unit/build only; there is
no Playwright/Chromium execution anywhere. The previous PRs (#11, #12) shipped
browser test scripts but explicitly stated they were **not executed** ("Not
executed in this sandbox — no system browser").

Why it is a problem: R1–R3 are cross-origin behaviors (redirects, CORS, cookie
credentials) that cannot be proven with mocked fetch in Node. Every claim about
"cross-origin peer composition works / fails closed" is currently unverified.

Impact: the central acceptance criterion (real browser interoperability with
two distinct origins) has no evidence.

Plan: Playwright + real Chromium over four distinct localhost origins (app
:4173, peer :4611, LLM router :4612, attacker :4613): cross-origin peer flow
with real UI consent, redirect-hijack fail-closed, consent decline/revoke,
credential isolation (a fake BYOK key must appear only in router-origin
`Authorization` headers and never in peer requests), malformed manifest
fail-closed, and the local action receipt flow. Chromium is provided by the
`@sparticuz/chromium` npm package (binary shipped in the tarball, no CDN), with
security-weakening default flags (`--disable-web-security`,
`--allow-running-insecure-content`, `--disable-site-isolation-trials`)
**stripped** so CORS and isolation are genuinely exercised. CI runs the same
suite on every PR.

## Implemented in this PR (and where each fix is proven)

| Risk | Fix (WaveHunter integration layer, `src/agent/security/`) | Proof |
| --- | --- | --- |
| R1 redirect/credential hijack | `originTrust.ts` + `fetchGuard.ts`: guarded `window.fetch` — cross-origin requests are policy-checked, forced to `credentials: "omit"` + `redirect: "error"`, response-origin-verified and size-capped; every decision audited | `fetchGuard.test.ts` (unit), browser specs `redirect-security.spec.ts` (302 hijack fails closed, attacker origin receives zero requests; oversize artifact rejected) |
| R2 unbounded consent | `consentLedger.ts`: explicit grants bound to origin + capability kind, `once` (consumed) / `session` (TTL) scopes, default-decline headless, revoke control, peer-identity change invalidation | `consentLedger.test.ts` (unit), browser spec `consent-flow.spec.ts` (decline stops the call, session grant avoids re-prompt, revocation re-arms, identity swap re-arms) |
| R3 persisted link trust | `peerLinkPolicy.ts`: stored `nsdeploy-link-v1::*` links sanitized at boot against the policy; programmatic `setLink` replaced by pinned, policy-checked `setValidatedPeerLink` | `peerLinkPolicy.test.ts` (unit, adversarial stored values) |
| R4 peer-attested provenance | `peerProvenance.ts`: origin-pinned JSON fetch with content-type/size/timeout checks, SHA-256 binding, eligibility report wrapped as `peer-attested` and surfaced in the UI | `peerProvenance.test.ts` (unit incl. adversarial artifacts), browser spec `cross-origin-peer.spec.ts` (attestation line rendered) |
| R5 no real-browser proof | `playwright.config.ts` + `tests/browser/`: real Chromium (binary from npm, security-weakening flags stripped), four distinct origins (app :4173 / peer :4611 / router :4612 / attacker :4613), CI job `browser-tests` | 11 Playwright scenarios, executed locally and in CI; not skipped anywhere |

Additional hardening shipped with the same changes:

- The workbench clears the upstream compiled-peer cache before every consented
  run, so the peer manifest (identity, policy, content) is re-verified each run
  instead of being silently reused (found while writing the identity-swap test).
- Every cross-origin fetch decision, consent decision, revocation and
  stored-link removal is recorded in an in-session audit trail
  (`audit.ts`) rendered in the workbench.
- Peer URLs are pinned: HTTPS (loopback http only for reproducible tests), no
  userinfo/query/fragment, and the last path segment must be the exact network
  name the caller intends to run. A plain-http non-loopback URL is rejected
  live in the workbench UI (protocol-downgrade prevention, browser-proven).
- Concurrent consent requests are queued in the workbench, never overwritten:
  replacing an in-flight prompt would leave its promise unresolved (the
  runtime would hang on a consent question nobody can answer). The ledger
  unit-tests prove expiry re-prompts after TTL and that concurrent requests
  each get their own prompt with no shared/replayed grant.
- Protocol-failure behaviors are browser-proven over real HTTP: an artifact
  served with `text/html` content type is rejected by the provenance layer; a
  model transport destroyed mid-stream produces an honest failure with no
  artifact fetch and no fabricated success.

## Considered and deliberately deferred

- **Content-Security-Policy response headers (`frame-ancestors`, report-only
  phase).** An enforcing `<meta http-equiv="Content-Security-Policy">` IS now
  injected into the production document at build time
  (`vite.config.ts`, `apply: 'build'`; dev/HMR unaffected): `default-src
  'none'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'` (the vendored
  runtime templates six inline `style="…"` attributes; CSS cannot execute
  script and CSS-based exfiltration is closed by `img-src 'self' data:`),
  `worker-src 'self' blob:` (upstream's coded-tool sandbox starts a worker from
  a host-fetched blob by design), `frame-src 'none'`, `object-src 'none'`,
  `base-uri 'none'`, `form-action 'none'`, and `connect-src 'self' http:
  https:`. The connect-src allowlist is deliberately broad and documented:
  peer origins are user-entered at runtime, so CSP cannot enumerate them —
  egress policy (origin trust, credential strip, redirect ban, response cap)
  is the fetch guard's job; `file:`/`data:` connections stay blocked. What
  remains header-only (impossible in a meta tag): `frame-ancestors`
  (clickjacking — irrelevant for this local demo) and a report-only rollout
  phase. The CSP browser test asserts the policy is served AND that the full
  app surface runs without a single violation — this test caught a real
  regression during development: omitting `connect-src` entirely falls back to
  `default-src 'none'` and blocks even same-origin fetches.
- **Modifying vendored runtime code.** Rejected: upstream stays untouched; all
  mitigations live in WaveHunter's integration layer, which also keeps them
  unit-testable in strict TypeScript.
- **Persisting consent across reloads.** Rejected on purpose: grants are
  in-memory per page session. Persisted grants would reintroduce the
  "permanent, broad permission" failure mode this review is fixing.
