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

## Automatic deployments and live checks

All four projects are connected to the `BrainEno/wave-hunter` GitHub repository. The Pages production branch is temporarily set to the PR #17 branch. Every push to any repository branch triggers a build: the production branch updates the stable project URL, while other branches receive their own Cloudflare Pages Preview alias. Preview deployments are enabled for all branches, and build watch paths include `*` so repository changes are not silently skipped.

The live HTTPS workflow `.github/workflows/live-https-smoke.yml` also runs on every push. It derives the Cloudflare Pages branch alias from `github.ref_name` (lowercase, non-alphanumeric characters replaced with hyphens), waits until all four origins publish the exact pushed commit SHA and branch, and then verifies:

- The app returns HTML and publishes its agent manifest and network.
- The manifest declares all four deterministic actions.
- Each publisher serves its manifest, network and guidelines as JSON.
- Publisher JSON responses include `Access-Control-Allow-Origin: *`.
- Each published fixture explicitly identifies itself as synthetic and fictional.

The workflow's `PRODUCTION_BRANCH` value must match the Cloudflare Pages production branch. When the PR #17 implementation is accepted and merged, change the four Pages projects' production branch and this workflow value to `main`. This makes future pushes to `main` the production deployment and keeps other branches as previews.

The existing `CI` workflow remains responsible for type checking, formatting, unit tests, build validation and local multi-origin Chromium security tests. The live HTTPS workflow adds a separate check of the artifacts actually published by Cloudflare.

## Production cutover

Do not treat this staging setup as a production approval or as evidence that PR #17 has passed independent code review. After PR #17 is reviewed and merged, update the four Pages projects' production branch from `agent/gemini/17-open-agentic-web-interop` to `main`, and update `PRODUCTION_BRANCH` in `.github/workflows/live-https-smoke.yml` to `main`. Re-run the live HTTPS checks against the production build before marking public HTTPS interoperability as verified.

No API keys, router credentials, manuscript text or private user data are stored in the Pages build configuration.
