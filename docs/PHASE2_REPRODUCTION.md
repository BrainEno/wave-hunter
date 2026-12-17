# Phase 2 Browser Demo: Reproduction and Evidence Status

This guide describes the current implementation and the evidence still required. It is not a claim of a successful browser run or Profile 0.2 conformance.

## Local checks

Prerequisites: Node.js 22 and pnpm 9.15.0.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
corepack pnpm build
corepack pnpm format:check
```

Start the existing WaveHunter app with `corepack pnpm dev --host 0.0.0.0`. In the app, open **Load official nsDeploy runtime**. The workbench disables the runtime's free-form chat and offers a fixed local catalog prompt. The runtime action proposal must be reviewed in its action confirmation UI before an action is executed. The returned result is from the existing synthetic catalog; it is not live publisher research.

## Cross-origin peer setup (not yet run)

1. Publish the contents of `public/fictional-peer/` under a separate, publicly reachable HTTPS origin from the WaveHunter app. Keep `agent-manifest.json`, `fictional_publisher.network.json`, and `guidelines.json` in the same directory. The network URL supplied in the workbench must end with `/fictional_publisher` and resolve to that exact directory's published network name.
2. Configure the peer host to return appropriate CORS headers for unauthenticated GETs to its `agent-manifest.json`, `fictional_publisher.network.json`, and `guidelines.json`. Do not enable credentialed requests. Confirm the browser's native CORS checks remain active.
3. In the workbench, enter the HTTPS peer network URL and review the displayed origin and purpose. The first approval only authorizes the fixed synthetic-guidelines demonstration; the upstream nsDeploy consent card must also be explicitly approved before the runtime fetches and runs the peer. Declining either approval must leave the peer uncontacted.
4. Inspect the runtime trace for the exact peer origin and successful remote-call event. Only after that event does WaveHunter request `guidelines.json` from the same origin (with credentials omitted and redirects rejected), validate the artifact, and invoke the existing deterministic eligibility engine. Verify the report includes source URLs, excerpts, verification times, and evidence age; synthetic values remain labeled as synthetic.
5. Repeat with a rejected consent, malformed artifact, unavailable peer, disallowed HTTP URL, and a CORS failure. Each case must end without a success claim or eligibility result. Test a redirect to a different origin separately; the pinned runtime currently has no verified renewed-consent result for redirected manifest/network fetches, so this is a known acceptance blocker rather than a passing test.

## Current limitations

- The fictional peer has not been deployed to a second HTTPS origin, and no real-browser/Playwright interoperability run has been performed.
- The peer fixture's `.invalid` evidence URLs and 2026-12-17 verification timestamps are test data, not publisher evidence.
- The app's manifest names a default inference endpoint, but reachability, no-key judge access, provider funding, server-side key custody, quotas, and spend limits are not verified or configured here. No inference success should be inferred from local validation/build output.
- The manifest explicitly marks MCP as unavailable. The integrated grounded capability is the browser action registry backed by WaveHunter's existing catalog and eligibility engine.
- Local unit tests validate schemas and deterministic logic only. They are not browser interoperability evidence, CI evidence, deployment evidence, or Profile 0.2 compliance evidence.
