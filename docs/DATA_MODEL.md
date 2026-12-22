# Data Model

> **Language:** **English** | [简体中文](DATA_MODEL.zh-CN.md)

This is the challenge MVP's static, evidence-first contract, not a database schema.

## Guideline record

A publisher/opportunity record should include a stable ID, publisher name, official guidelines URL, last verification timestamp, accepted genres/languages, word or line limits, open/closed status and submission window (with timezone), fee/currency, simultaneous-submission policy, previously-published-work policy, stated AI-use policy, rights information where relevant, response-time information only when evidenced, and evidence records for each material field.

## Evidence record

Each material rule must carry:
- Official source URL.
- Short verbatim excerpt.
- Retrieval/verification timestamp.
- Field or rule supported.
- Verification method.
- Status: current, stale, conflicting, or unverified.

Do not use a source citation to support a claim the page does not establish. Split claims when they require different evidence.

## Qualification result

Each applicable constraint returns exactly one status:
- **pass:** current official evidence establishes compliance.
- **fail:** current official evidence establishes a violation.
- **unknown:** evidence is missing, stale, ambiguous, or conflicting.

Include constraint name, status, concise reason, source URL, excerpt, and verified-at timestamp. Unknown is not false.

## Schedule model

A schedule item references the opportunity, open window, fee, simultaneous-submission policy, and evidenced response-time information. Unknown simultaneous-submission policy may use a conservative scheduling assumption, explicitly labeled as an assumption rather than publisher policy. Unknown response times remain unknown; the writer may set a personal planning interval, but it must not be represented as publisher data.

## Demo data separation

Store real manually verified records separately from fictional demo records. Mark fictional publishers/rules clearly in data and UI. Never present synthetic data as real publisher policy. Do not scrape or import competitor datasets.

## Manuscript boundary

Do not store manuscript bodies. Calculate word count in the browser. Only minimum user-approved metadata may be sent to a remote tool or model.
