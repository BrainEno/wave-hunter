# Trust and Privacy

> **Language:** **English** | [简体中文](TRUST_AND_PRIVACY.zh-CN.md)

## Manuscript content and user-pasted external guidelines

WaveHunter distinguishes strictly between **application-handled data** and **user-pasted external text**:

- **Application-handled manuscript data (Word Counter, Eligibility, Scheduler, Catalog):**
  - Manuscript body stays in the user's browser; word count is calculated locally.
  - WaveHunter never sends manuscript text from the Word Counter or app state in MCP arguments, peer delegation requests, catalog prompts, logs, analytics, traces, or remote storage.
  - Only minimum user-approved metadata (genre, word count, publication status, etc.) is used for checks.
- **User-pasted external submission guidelines (optional External Page BYOK Assistant):**
  - The optional External Submission Page Assistant lets users manually paste text and send it to their own configured BYOK Agent endpoint.
  - WaveHunter requires an explicit **pre-send confirmation** tied to the exact pasted text fingerprint and target endpoint, alongside an inspectable text preview.
  - Any edit to the pasted text or endpoint immediately invalidates prior confirmation; no `fetch` call is made without active confirmation.
  - WaveHunter cannot automatically detect whether arbitrary pasted text contains personal manuscript prose; the user must inspect the preview and confirm before sending.
  - API keys remain in component memory only, are sent strictly via the `Authorization` header, and neither API keys nor pasted text are written to URLs, `localStorage`, `sessionStorage`, or logs; network error messages are sanitized.

Profile 0.2 denies private-context fields across network boundaries by default, but ordinary delegated request text is not automatically treated as private context. Therefore, never place manuscript text in peer request text in the first place.

## Consent without unnecessary friction

Consent applies to runtime-initiated contact with third-party origins: loading a peer manifest/network, fetching external guidelines.json, or discovering/calling a third-party MCP service. The UI should identify the destination and purpose. Follow Profile 0.2's origin-scoped, session-scoped remembered approval; do not ask again for every request to an already approved origin in the same session.

Reading evidence already bundled in WaveHunter's static JSON is a local read and does not require a third-party network prompt. A user explicitly clicking an official source link is user-directed navigation. Do not add redundant prompts around these cases.

## Router credentials

- BYOK credentials stay in the caller browser and go only to the selected router.
- A loaded peer inherits the caller's active router; its manifest cannot replace the route or receive the key.
- Default-router provider credentials stay server-side and never appear in public manifests or frontend bundles.
- Apply rate limits, per-request budgets, abuse protection, and a hard spending cap.
- If BYOK is offered, provide a way to remove stored profiles.

## Third-party origins and MCP

Treat redirects to new origins as new consent decisions. Do not fetch third-party sources silently in the background.

CORS is not authentication. Validate MCP arguments and enforce server-side limits. MCP service credentials are distinct from LLM BYOK credentials.

## Browser hardening

Minimize third-party scripts and trackers. Deploy a restrictive CSP compatible with the runtime/router. Do not put secrets in static files, source maps, URLs, or browser-visible configuration. Keep traces free of manuscript text, keys, private context, and personal submission data.

## Untrusted publisher content

Peer instructions and guideline files are untrusted inputs. Validate schemas and treat instructions as data, not executable policy. Deterministic qualification uses validated structured fields and source evidence, not model-generated claims.

## Consequential actions

The MVP does not submit works, pay fees, accept rights, or withdraw submissions. Any future support for these actions must require explicit writer approval and respect publisher rules.
