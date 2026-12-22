# Cloudflare Pages staging deployment

This deployment is a **public HTTPS staging environment for PR #17**, not the project's production release. The production GitHub branch remains `main`; these Pages projects temporarily track `agent/gemini/17-open-agentic-web-interop` so the interoperability work can be exercised against real, separate HTTPS origins before it is accepted.

## Public staging origins

| Role | Cloudflare Pages project | HTTPS origin |
| --- | --- | --- |
| WaveHunter application | `wavehunter-preview` | https://wavehunter-preview.pages.dev |
| Lantern Grove synthetic publisher | `wh-lantern-grove-preview` | https://wh-lantern-grove-preview.pages.dev |
| Briarwood synthetic publisher | `wh-briarwood-preview` | https://wh-briarwood-preview.pages.dev |
| Copper Harbor synthetic publisher | `wh-copper-harbor-preview` | https://wh-copper-harbor-preview.pages.dev |

The three publisher fixtures are deliberately fictional. Their records must never be represented as real submission opportunities.

## Automatic deployments

All four projects are connected to the `BrainEno/wave-hunter` GitHub repository. The Pages production branch is temporarily set to the PR #17 branch; pushes to it trigger deployments. Other branches and pull requests use Pages Preview Deployments. Build watch paths include `*` so repository changes are not silently skipped.

The app project runs the pinned pnpm install and `pnpm build`, then publishes `dist/`. Each publisher project publishes its own `public/fictional-nodes/<node>/` directory and copies the shared `deploy/publisher-nodes/_headers` rules into that published root. The three publisher origins remain distinct so browser cross-origin checks exercise actual HTTPS origins.

Each build writes a `deployment.json` containing the exact `CF_PAGES_COMMIT_SHA` and `CF_PAGES_BRANCH`. The GitHub Actions workflow `.github/workflows/live-https-smoke.yml` waits until all four stable origins report the same commit and branch, then checks:

- The app returns HTML and publishes its agent manifest and network.
- The manifest declares all four deterministic actions.
- Each publisher serves its manifest, network and guidelines as JSON.
- Publisher JSON responses include `Access-Control-Allow-Origin: *`.
- Each published fixture explicitly identifies itself as synthetic and fictional.

The existing `CI` workflow remains responsible for type checking, formatting, unit tests, build validation and local multi-origin Chromium security tests. The live HTTPS workflow adds a separate check of the artifacts actually published by Cloudflare.

## Production cutover

Do not treat this staging setup as a production approval or as evidence that PR #17 has passed independent code review. After PR #17 is reviewed and merged, update the four Pages projects' production branch from `agent/gemini/17-open-agentic-web-interop` to `main`. Keep Preview Deployments enabled so future PRs receive isolated deployment URLs. Re-run the live HTTPS checks against the production build before marking public HTTPS interoperability as verified.

No API keys, router credentials, manuscript text or private user data are stored in the Pages build configuration.
