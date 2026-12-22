# Cross-Origin Publisher Node Deployment Guide (Static HTTPS)

> **Language:** **English** | [简体中文](PUBLISHER_NODE_DEPLOYMENT.zh-CN.md)

WaveHunter ships three pre-generated, self-contained synthetic publisher nodes under `public/fictional-nodes/`:

| Node directory | Network name | Manifest & network files | Guidelines artifact |
| --- | --- | --- | --- |
| `public/fictional-nodes/lantern-grove/` | `fictional_publisher` | `agent-manifest.json`, `fictional_publisher.network.json` | `guidelines.json` |
| `public/fictional-nodes/briarwood/` | `briarwood_speculative` | `agent-manifest.json`, `briarwood_speculative.network.json` | `guidelines.json` |
| `public/fictional-nodes/copper-harbor/` | `copper_harbor_poetry` | `agent-manifest.json`, `copper_harbor_poetry.network.json` | `guidelines.json` |

All three nodes are **pure static JSON directories** with zero backend, database, or paid hosting requirements.

> **Deployment status**: These nodes have been verified in real Chromium across five distinct local HTTP origins (`localhost:4173`, `:4611`, `:4612`, `:4614`, `:4615`) by `pnpm test:browser`. **Public HTTPS hosting has not yet been deployed** because this PR does not have access to production hosting credentials. The maintainer must complete the steps below to achieve public HTTPS verification.

## Hosting requirement: distinct HTTPS origins

Open Agentic Web MVP Profile 0.2 requires peer nodes to live on **genuinely distinct HTTPS origins** (different scheme/host/port — not merely different URL paths on the same origin). Free static hosts that satisfy this with zero paid dependency include:

- **Cloudflare Pages** (three separate projects, e.g. `wh-lantern-grove.pages.dev`, `wh-briarwood.pages.dev`, `wh-copper-harbor.pages.dev`)
- **Netlify** (three separate sites, e.g. `wh-lantern-grove.netlify.app`, `wh-briarwood.netlify.app`, `wh-copper-harbor.netlify.app`)
- **GitHub Pages** on separate repositories or custom subdomains (`lantern-grove.<domain>`, `briarwood.<domain>`, `copper-harbor.<domain>`)

## Required CORS and content-type headers

Every publisher node origin must serve `agent-manifest.json`, `<network>.network.json`, and `guidelines.json` with:

```text
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, HEAD, OPTIONS
Content-Type: application/json; charset=utf-8
X-Content-Type-Options: nosniff
```

For Cloudflare Pages or Netlify, place the following `_headers` file at the root of each deployed node directory (or copy the template at `deploy/publisher-nodes/_headers`):

```text
/*
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  X-Content-Type-Options: nosniff

/*.json
  Content-Type: application/json; charset=utf-8
```

## Maintainer deployment checklist

1. Regenerate and verify static node artifacts before deploying:
   ```bash
   pnpm nodes:check
   ```
2. Deploy WaveHunter itself (`dist/` from `pnpm build`) to its primary HTTPS origin (for example, `https://wavehunter.pages.dev`).
3. Deploy each of the three directories under `public/fictional-nodes/` to its own distinct HTTPS origin, including the `_headers` file above.
4. Verify CORS and JSON headers from a clean shell:
   ```bash
   for origin in https://<lantern-origin> https://<briarwood-origin> https://<copper-origin>; do
     curl -sI -H "Origin: https://<wavehunter-origin>" "$origin/agent-manifest.json"
     curl -sI -H "Origin: https://<wavehunter-origin>" "$origin/guidelines.json"
   done
   ```
   Confirm `HTTP/2 200`, `access-control-allow-origin: *`, and `content-type: application/json`.
5. Open the deployed WaveHunter HTTPS URL in a clean browser, load the official nsDeploy runtime, enter each distinct HTTPS network URL (`https://<briarwood-origin>/briarwood_speculative`, etc.), grant explicit consent, and record the verified browser version, date, and public URLs in `docs/OPEN_AGENTIC_WEB_COMPLIANCE.md`.
