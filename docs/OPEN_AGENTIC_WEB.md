# Open Agentic Web Interoperability

## Normative version

The challenge rules require the specification published at the start of the submission period, which began 2026-11-11 at 8:00 p.m. Pacific Time.

The latest commit to the official specification file before that start was **fd872b9221aeb8ff762b75a5badbf84b23c133cc**, dated 2026-11-10 15:50:31 UTC. It is **MVP Profile 0.2**, dated 2026-11-06. The official repository later published Profile 0.3 on 2026-11-18 (commit a0ceda34e4f2e653223e13e63282abc9b60eaf7c). Profile 0.3 is useful context but is not the contest baseline unless rules are amended.

Sources:
- [Official challenge rules](https://cognizant-agenticweb.devpost.com/rules)
- [Pinned MVP Profile 0.2](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- [nsDeploy runtime](https://github.com/cognizant-ai-lab/nsdeploy)
- [Neuro SAN HOCON reference](https://github.com/cognizant-ai-lab/neuro-san/blob/main/docs/agent_hocon_reference.md)

## Mental model

A conforming site publishes a data-only Agent Network. The visitor's browser runs it using an active LLM router. With user approval, the caller's browser runtime fetches another site's published network and runs that peer network locally. This is not a remote agent-server call.

## Publication artifacts

- **agent-manifest.json:** public index of networks, names, front_man, resolved network locations, and applicable site-level router/peer-policy metadata.
- **Resolved network JSON:** JSON serialization preserving the Neuro SAN Agent Network data model. Resolve includes and substitutions before publishing.
- **links.json:** publish when named peer references are used; it maps symbolic names to peer network URLs. It is not needed when there are no named peer links.
- **CORS:** public artifacts fetched from another origin must permit browser access. Production uses HTTPS.

## Runtime and capabilities

Use the official nsDeploy browser runtime as-is. It loads the manifest/network, validates the network, runs internal agents in the browser, supports MCP tools, and composes peer networks.

The runtime's MCP client calls hosted MCP servers from the browser. The MCP server must permit the caller origin through CORS. The runtime obtains user approval before discovering or calling third-party MCP services.

Cross-origin site-action transport is an extension, not part of Profile 0.2 MVP. Do not build a cross-origin action bridge.

## Inference and credentials

Profile 0.2's interoperability checks expect a site-provided default router and model. Provide a working default route so judges do not need their own key. BYOK is optional; if offered, demonstrate it.

A loaded peer inherits the caller's active router and model policy. Its manifest cannot override the caller's route. A BYOK key is sent only to the selected router, never to a peer site, manifest, prompt, action argument, trace, or analytics.

## Consent, private context, and errors

- Identify third-party origin and purpose and obtain approval before runtime-initiated contact.
- Remember approval per origin for the current session, as allowed by Profile 0.2; do not prompt for every request to an already approved origin.
- Treat a redirect to a different origin as a new destination.
- Private-context fields do not cross network boundaries by default; only explicitly allowed fields may cross.
- Ordinary delegated request text is not automatically filtered as private context. Never put manuscript text in peer request text.
- Reject malformed networks, unresolved references, unauthorized destinations, and over-budget requests; report failure visibly.
- Keep execution budgets finite and expose relevant errors and contacted origins.

## Static publisher data

guidelines.json is a WaveHunter-specific extension, not a required Open Agentic Web artifact. A publisher node may expose it as a public CORS-enabled JSON resource. WaveHunter fetches it in its own browser code after consent, validates it, and runs deterministic checks. The nsDeploy peer loader does not automatically fetch arbitrary guidelines.json files.

## Official MVP checks

Profile 0.2 Section 6 checks:
1. Publish a two-agent network and manifest on ordinary HTTPS hosting.
2. Run in-browser using the site's default router/model; if BYOK is offered, demonstrate it.
3. Call an internal agent and at least one grounded MCP capability or registered local site action.
4. After approval, load an exact named network from a second origin and run it locally.
5. Show that the peer never receives the user's key and cannot change the caller's router.
6. Show private context is absent at the peer unless explicitly allowed.
7. Show invalid network, composition cycle, over-budget request, and denied-origin failures visibly.

See [the compliance checklist](OPEN_AGENTIC_WEB_COMPLIANCE.md) for validation methods and status.
