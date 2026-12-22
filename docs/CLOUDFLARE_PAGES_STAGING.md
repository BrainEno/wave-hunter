# Cloudflare Pages deployment

WaveHunter is deployed to Cloudflare Pages. All four Pages projects are connected to the `BrainEno/wave-hunter` GitHub repository and now use `main` as their production branch. The active production build is published at the stable project URLs below; every non-production branch, including PR branches, receives its own Preview Deployment.

## Production HTTPS origins

| Role | Cloudflare Pages project | Production HTTPS origin |
| --- | --- | --- |
| WaveHunter application | `wavehunter-preview` | https://wavehunter-preview.pages.dev |
| Lantern Grove synthetic publisher | `wh-lantern-grove-preview` | https://wh-lantern-grove-preview.pages.dev |
| Briarwood synthetic publisher | `wh-briarwood-preview` | https://wh-briarwood-preview.pages.dev |
| Copper Harbor synthetic publisher | `wh-copper-harbor-preview` | https://wh-copper-harbor-preview.pages.dev |

The three Publisher Nodes are deliberately fictional interoperability fixtures. Their records must never be represented as real submission opportunities.

## Automatic deployments and live checks

All four projects deploy on every Git push. Commits to `main` update the stable production origins above. Commits to other branches create isolated Cloudflare Pages Preview Deployments with a branch alias; the exact commit URL remains available for each deployment.

Build watch paths include `*` so repository changes are not silently skipped. The app project runs the pinned pnpm install and `pnpm build`, then publishes `dist/`. Each publisher project publishes its own `public/fictional-nodes/<node>/` directory and copies the shared `deploy/publisher-nodes/_headers` rules into that published root. The three publisher origins remain distinct so browser cross-origin checks exercise real HTTPS origins.

Each build writes a `deployment.json` containing the exact `CF_PAGES_COMMIT_SHA` and `CF_PAGES_BRANCH`. The GitHub Actions workflow `.github/workflows/live-https-smoke.yml` runs on every push. It derives the Cloudflare Pages branch alias from `github.ref_name` (lowercase, non-alphanumeric characters replaced by hyphens), uses the stable project origin for `main`, waits until all four origins publish the exact pushed commit SHA and branch, and then verifies:

- The app returns HTML and publishes its agent manifest and network.
- The manifest declares all four deterministic actions.
- Each publisher serves its manifest, network and guidelines as JSON.
- Publisher JSON responses include `Access-Control-Allow-Origin: *`.
- Each published fixture explicitly identifies itself as synthetic and fictional.

The workflow's `PRODUCTION_BRANCH` value must remain aligned with the four Cloudflare Pages production branch settings. The existing `CI` workflow separately checks type safety, formatting, unit tests, build validation and local multi-origin Chromium security behavior. The live HTTPS workflow checks the artifacts actually published by Cloudflare.

## Production and preview discipline

A green local/browser CI result does not by itself establish public HTTPS interoperability. The live smoke check must also pass for the exact commit on all four public origins. Preview deployments are not production approval; review and merge the relevant pull request before a change reaches `main`.

No API keys, router credentials, manuscript text or private user data are stored in the Pages build configuration.
