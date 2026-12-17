# Vendored nsDeploy Browser Runtime

This directory contains the **official nsDeploy browser runtime**, copied
verbatim (unmodified) from the upstream project so WaveHunter can run a real
Open Agentic Web runtime in the browser with no agent server.

- **Upstream:** https://github.com/cognizant-ai-lab/nsdeploy
- **Version:** 0.1.0 (as published by the upstream repository)
- **License:** Apache License 2.0 (see `UPSTREAM_LICENSE.txt`)
- **Integrity:** The files here are byte-for-byte copies of the upstream
  `nsdeploy/runtime/` tree. They are intentionally **not** rewritten,
  transpiled, or type-annotated to satisfy this repository's TypeScript
  standards.

## Why this directory is excluded from `tsc` and ESLint

The upstream runtime is plain JavaScript (ES modules) generated from a
different toolchain. It is third-party code that this project depends on but
does not own. Rewriting it to pass `tsc --noEmit` (strict mode, `no any`,
`noUncheckedIndexedAccess`) or ESLint would:

1. Violate the project rule that the official runtime must be used
   **unmodified** (no TS rewrite or imitation).
2. Create a maintenance fork that drifts from upstream on every release.

The strict TypeScript and no-`any` standards apply to **WaveHunter-owned
code only**. Third-party runtime code is excluded from typecheck and lint
with this stated reason. The Apache-2.0 license notice above is preserved.

## Layout

- `index.js` — public entry point; exports `boot(rootSelector, opts)`.
- `engine.js`, `kernel.js`, `runner.js`, `llm.js`, `actions.js`,
  `action-transport.js`, `byok.js`, `sandbox.js`, `sandbox-worker.js`,
  `ui.js`, etc. — the runtime internals.
- `generated/agent-runner.bundle.js` — the prebuilt LangChain.js agent loop.
- `ts-package/` — the neuro-san TypeScript runtime package.

## Integration

`src/oaw/bootRuntime.ts` imports `boot` from this directory and mounts the
runtime into a WaveHunter-owned container. WaveHunter registers grounded
site actions through the runtime's `ActionRegistry` (see
`public/site-actions.js`) and publishes a real two-agent network
(`public/wave_hunter.network.json`) plus `public/agent-manifest.json`.

Because this directory lives under `public/`, Vite copies it verbatim to
`dist/runtime/` on build, so the runtime is served at the `/runtime/` path
the `boot()` API and `action-bridge.html` expect.
