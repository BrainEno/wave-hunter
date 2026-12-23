# WaveHunter — Short Competition Description

**Check the rules. Keep the work yours.**

WaveHunter is a browser-based, evidence-grounded submission-rules checker for independent fiction and poetry writers, built on the Open Agentic Web (MVP Profile 0.2) and the official `nsDeploy` browser runtime.

Instead of judging literary merit, rewriting prose, or uploading unpublished manuscripts, WaveHunter reads machine-readable publisher guidelines, delegates evidence normalization across a two-agent in-browser network (`wave_hunter_assistant` -> `publisher_evidence_normalizer`), and evaluates concrete submission constraints deterministically (`pass`, `fail`, or `unknown`) with official source URLs, verbatim excerpts, and verification timestamps.

With explicit user consent, WaveHunter loads named peer networks from separate HTTPS publisher origins and executes them locally in the caller's browser while preserving router inheritance, BYOK key isolation, and private-context (`slyData`) filtering. Manuscript text stays strictly in the browser—word count is computed locally and never transmitted to peers, prompts, logs, or remote storage.

WaveHunter separates its curated 25-record real publisher catalog from synthetic fictional publisher nodes (`Lantern Grove`, `Briarwood Speculative Quarterly`, `Copper Harbor Poetry`) and clearly labels peer-attested remote OAW nodes as requiring manual verification. The static app and all three fictional publisher nodes are live on four separate Cloudflare Pages HTTPS origins; a funded no-key default inference router with a server-side spending cap remains an external infrastructure dependency tracked in Issue #1.
