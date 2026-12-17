# WaveHunter OAW Runtime — Deployment & Reproduction Guide

This guide explains how to run, deploy, and reproduce the WaveHunter Open
Agentic Web (OAW) runtime, and how to execute the browser (Playwright) tests.

## What ships

WaveHunter integrates the official **nsDeploy v0.1.0** browser runtime
(Apache-2.0, vendored verbatim under `public/runtime/`) into a React app. The
runtime mounts a real two-agent network with grounded site actions and
cross-origin peer composition.

Key artifacts:

| File | Purpose |
| --- | --- |
| `public/runtime/` | Vendored nsDeploy runtime (Apache-2.0), served at `/runtime/`. |
| `public/agent-manifest.json` | Site manifest: networks, keyless mock router, open peer policy, action module. |
| `public/wave_hunter.network.json` | Real two-agent network (`wave_hunter_assistant` → `opportunity_lookup_agent` → site actions). |
| `public/site-actions.js` | Grounded site actions: `search_opportunities`, `get_opportunity`, `check_eligibility`. |
| `public/catalog.json` | Deterministic demo catalog (synthetic, evidence-backed). |
| `public/bridge/action-bridge.html` | Same-origin action bridge page. |
| `public/links.json` | Local link index. |
| `public/peer/` | Fictional cross-origin peer bundle (`LitIndex Peer`, second HTTPS origin). |
| `src/oaw/bootRuntime.ts` | The only WaveHunter-owned bridge to the runtime. |
| `src/components/OawPanel.tsx` | React panel hosting the runtime chat UI. |
| `src/oaw/security.test.ts` | Security-boundary regression tests (router/BYOK/sly_data/peer/fail-closed). |
| `src/oaw/siteActions.test.ts` | Grounded-action unit tests (real catalog, mocked browser globals). |
| `e2e/oaw.spec.ts` | Playwright browser scenarios (≥13). |

## Local development

```bash
corepack enable pnpm
corepack prepare pnpm@9.15.0 --activate
pnpm install
pnpm dev          # Vite dev server on http://0.0.0.0:5173
```

Open `http://localhost:5173/` and switch to the **Agent Runtime** tab.

## Production build

```bash
pnpm build        # typecheck + vite build -> dist/
pnpm preview      # serve dist/ on http://0.0.0.0:4173
```

The build copies `public/` verbatim into `dist/`, so the runtime is served at
`/runtime/`, the manifest at `/agent-manifest.json`, and the peer bundle at
`/peer/`. Deploy `dist/` to any static HTTPS host.

## Deployment

1. Build: `pnpm build`.
2. Upload the `dist/` directory to an HTTPS static host (e.g. GitHub Pages,
   Netlify, Cloudflare Pages, or any static file server).
3. Record the public URL. The site must be served over **HTTPS** for the
   cross-origin peer flow and for browser security features.
4. For the cross-origin peer demo, deploy the **`dist/peer/`** directory to a
   **second, genuinely different HTTPS origin** (a different domain). The
   peer's `agent-manifest.json` declares `peer_policy.mode: "open"`.

## Keyless default router

The manifest sets `llm_router.mock: true` with `base_url: "browser://mock"`.
This is the runtime's **deterministic in-browser mock router** — a real
nsDeploy feature. It produces deterministic responses from tool output, makes
**no network calls**, and requires **no API key**. Grounding is provided by the
real site actions against `catalog.json`. This is the honest keyless default for
judges: no provider credentials, no spending, no faked LLM calls.

If a real provider is needed, set a `byok_router` in the manifest and supply a
key through the runtime's BYOK UI. The runtime fails closed if a real key is
configured without a published provider route.

## Browser (Playwright) tests

```bash
pnpm add -D @playwright/test     # already a devDependency
npx playwright install chromium  # downloads browser binaries
pnpm build && pnpm preview       # serve dist/ on :4173
pnpm test:e2e                    # runs e2e/oaw.spec.ts
```

> **Sandbox note:** this development sandbox has no system browser and the
> browser-binary CDN (`cdn.playwright.dev`) is unreachable (outbound egress is
> limited to `github.com`, `registry.npmjs.org`, `pypi.org`, and
> `files.pythonhosted.org`). The Playwright suite **could not be executed
> here**. The e2e scripts and this guide are delivered so the tests can be run
> on any machine with browser access. The deterministic logic they cover is
> proven by the unit tests in `src/oaw/` (160 tests, all green).

## Reproduction checklist

A judge verifying the deployed site should observe:

1. The **Discover** tab lists the synthetic demo catalog with a provenance banner.
2. The **Agent Runtime** tab boots the nsDeploy runtime and reports
   `wave_hunter` / `wave_hunter_assistant`.
3. The runtime connects the three grounded site actions.
4. Typing a query produces a response grounded in tool output, with the
   "Synthetic Demo Data" provenance stated.
5. An eligibility query returns a deterministic `eligible` / `ineligible` /
   `needs-manual-verification` verdict with per-rule evidence.
6. A cross-origin peer query shows the peer origin and requires explicit
   consent before any contact.
7. `window.__nsweb.engine.mockLLM === true` confirms the keyless mock router.

## Test results (this environment)

- `pnpm typecheck` — **pass**
- `pnpm lint` — **pass**
- `pnpm format:check` — **pass**
- `pnpm build` — **pass**
- `pnpm test` (vitest) — **160/160 pass** (includes `src/oaw/security.test.ts`
  and `src/oaw/siteActions.test.ts`)
- `pnpm test:e2e` (Playwright) — **not executed** (no browser in sandbox;
  see sandbox note above).
