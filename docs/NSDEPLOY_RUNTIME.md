# Official nsDeploy Browser Runtime Integration

WaveHunter serves the official `nsdeploy/runtime` browser implementation from `cognizant-ai-lab/nsdeploy`, pinned to commit `11cd3acea436d67179cadc79c4b11d584d8959d1` (the source revision recorded in ADR-0004). Source: <https://github.com/cognizant-ai-lab/nsdeploy/tree/11cd3acea436d67179cadc79c4b11d584d8959d1/nsdeploy/runtime>.

The upstream runtime directory is copied intact to `public/runtime/`. The `AgentWorkbench` loads `/runtime/index.js` dynamically at runtime, calls the upstream `boot()` function, then registers the WaveHunter catalog actions through the returned action API. Vite copies the public assets without importing upstream code into the WaveHunter TypeScript graph. ESLint excludes only `public/runtime/**`, and Prettier ignores it, so upstream files are not reformatted or linted as application source. `public/runtime/LICENSE.txt` preserves the upstream Apache License 2.0 text. `public/runtime/UPSTREAM.md` records provenance and the unchanged-copy policy.

WaveHunter-owned application logic remains in strict TypeScript. It validates the local site-action inputs and public network artifacts, mounts the runtime, registers the real deterministic catalog handlers, and validates the fictional peer artifact before running the existing deterministic eligibility engine. The runtime's own consent card and action confirmation UI are retained. The workbench disables free-form runtime chat and sends only fixed demonstration prompts; the optional peer URL field is syntax-checked and the workbench displays the destination and purpose for an explicit first consent before starting the agent. The upstream runtime then presents its own peer-contact consent before fetching and executing a remote network.

The peer fixture under `public/fictional-peer/` is deliberately fictional and cannot be treated as publisher evidence. A judge must host it on a separate HTTPS origin, include the `fictional_publisher` network in the path, and configure CORS for the public artifact request. The app's peer flow fails closed on non-HTTPS URLs, non-JSON/malformed artifacts, CORS/network errors, redirects of the artifact fetch, mismatched origins, or failed deterministic validation. The upstream peer manifest's own router is intentionally an unusable `.invalid` address; peer calls must inherit the caller's router and key, but this behavior has not yet been demonstrated in a browser.

## Verification status and known gaps

- Local TypeScript validators, unit tests, lint, and production build can verify the application-owned contracts only; they do not prove browser interoperability.
- No Playwright/real-browser run, deployed HTTPS site, second-origin peer host, or successful live inference request has been verified.
- The configured default inference endpoint is not evidence of a reachable, funded, no-key judge route. No server-held provider key or enforceable rate/spend limit is configured in this repository.
- The upstream runtime source was inspected for consent-before-peer-fetch, local caller-router use, and composition controls. Redirects during the upstream manifest/network fetch flow have not been verified to trigger renewed consent for a changed origin. Do not treat this integration as Profile 0.2 compliant until that behavior is tested and addressed without changing the pinned runtime's semantics.
- MCP is explicitly unavailable in the published manifest; the grounded capability demonstrated here is the WaveHunter-owned browser action registry, not an MCP server.

These limitations are blockers for the requested end-to-end acceptance evidence. Do not use this document as a claim of deployment, successful live-model access, or Profile 0.2 conformance.
