# Official nsDeploy Browser Runtime Integration

WaveHunter serves the official `nsdeploy/runtime` browser implementation from `cognizant-ai-lab/nsdeploy`, pinned to commit `11cd3acea436d67179cadc79c4b11d584d8959d1` (the source revision recorded in ADR-0004). Source: <https://github.com/cognizant-ai-lab/nsdeploy/tree/11cd3acea436d67179cadc79c4b11d584d8959d1/nsdeploy/runtime>.

The upstream runtime directory is copied intact to `public/runtime/` and is never modified. `AgentWorkbench` loads `/runtime/index.js` dynamically, calls upstream `boot()`, installs WaveHunter's origin trust policy, consent ledger, and cross-origin fetch guard (`src/agent/security/`), and registers all four deterministic WaveHunter browser actions (`search_opportunities`, `get_opportunity`, `check_eligibility`, `plan_submission_schedule`) through `registerWaveHunterActions`.

The top-level network (`public/wave_hunter.network.json`) is a genuine two-agent network: `wave_hunter_assistant` delegates structured publisher guideline normalization to the internal helper agent `publisher_evidence_normalizer` (which preserves provenance, unknowns, and conflicts, never invents rules, and never receives manuscript text) and exposes three named peer link slots (`fictional_publisher`, `briarwood_speculative`, `copper_harbor_poetry`).

## Verification status and remaining external blockers

- **Verified in real Chromium (`pnpm test:browser`)**:
  - Genuine internal two-agent delegation (`wave_hunter_assistant` -> `publisher_evidence_normalizer`) confirmed via runtime trace and validated JSON output.
  - Registered deterministic actions (`search_opportunities`, `check_eligibility`) executed through CRUSE confirmation and recorded as structured receipts.
  - Cross-origin peer loading across distinct local origins (`:4611`, `:4614`, `:4615`) with explicit consent, caller-router inheritance, BYOK key isolation, `slyData` private-context sentinel filtering, enforcing CSP, and fail-closed handling for CORS blocks, cross-origin redirects, malformed JSON, unexpected fields, unsupported protocol versions, invalid networks, missing agent references, circular composition, and budget exhaustion.
- **Not yet verified (external infrastructure blockers)**:
  - Public HTTPS deployment of WaveHunter and distinct HTTPS publisher-node origins (static artifacts and `_headers` template prepared in `docs/PUBLISHER_NODE_DEPLOYMENT.md`).
  - A live, funded, no-key default inference router with an enforceable server-side spending cap.
  - MCP remains explicitly unavailable in `public/agent-manifest.json`; grounded capabilities are provided through the registered local browser action API.
