# Product Requirements

## Release objective

Deliver a small but real agent-callable literary opportunity service with trustworthy data and a complete, human-approved preparation workflow.

## MVP capabilities

### Opportunity discovery

- Search and filter opportunities by genre, language, country/region, open status, deadline, word count, fee, and submission type.
- Return the official source URL and the last-verified timestamp for every actionable record.
- Distinguish open, closed, paused, and unknown status.
- Make stale or incomplete data visible.

### Manuscript profile

- Accept user-supplied metadata such as genre, word count, language, themes, and content notes.
- Treat manuscript text as private data.
- Do not retain full manuscript text longer than needed for the requested operation unless the user explicitly opts in.
- Never use private work for training or public indexing by default.

### Matching

- Apply hard eligibility checks before editorial-fit reasoning.
- Explain each match with evidence and uncertainty.
- Never invent editorial preferences or acceptance odds.
- Clearly separate eligibility from subjective fit.

### Submission preparation

- Prepare cover letters, bios, synopses, and checklists from user-approved facts.
- Respect each market's AI policy.
- Keep generated material editable and attributable to the writer.
- Do not represent AI-generated text as human-authored without the writer's direction.

### Submission assistance and tracking

- Support manual and browser-assisted workflows where permitted.
- Pause before final submission, payment, rights agreement, or withdrawal.
- Record submission status and dates only with user authorization.
- Provide export and deletion controls for personal records.

## Data quality requirements

Every opportunity should include, where available:

- Canonical opportunity ID and publisher identity.
- Official guidelines URL and source evidence.
- Last checked timestamp and verification method.
- Status and deadline (including timezone or an explicit unknown).
- Accepted genres, languages, and formats.
- Word/line limits and simultaneous-submission rules.
- Fees, payment details, rights terms, and withdrawal rules.
- AI-use policy and policy source.
- Confidence/completeness indicators.

Unknown values must remain unknown. Do not infer a deadline, fee, rights grant, or AI policy from an unrelated page.

## Acceptance criteria for an MVP opportunity

- A user can retrieve it through the public documented interface.
- The response contains a canonical source URL and verification timestamp.
- Eligibility constraints are machine-readable where possible.
- Unknown or stale fields are visibly represented.
- A human can open the official source and verify the record.

## Out of scope

- Guaranteed acceptance or editorial endorsement.
- Automated payment or rights acceptance.
- Circumventing anti-bot protections, CAPTCHAs, login controls, or terms of service.
- Broad expansion into grants, residencies, visual arts, or film festivals before the literary workflow is validated.
