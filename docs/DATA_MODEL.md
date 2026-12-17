# Data Model

This document defines the initial conceptual model. It is not yet a finalized database schema.

## Opportunity

An opportunity represents one submission call or a recurring submission program.

Suggested fields:

- `id`: stable internal identifier.
- `publisher_id`: canonical publisher or organization.
- `title`: public opportunity name.
- `opportunity_type`: magazine, publisher, contest, anthology, or other supported type.
- `status`: open, closed, paused, or unknown.
- `genres`: normalized genre identifiers.
- `languages`: accepted submission languages.
- `deadline_at`: timestamp or null.
- `deadline_timezone`: IANA timezone or unknown.
- `word_count_min` / `word_count_max`: numeric bounds or null.
- `fee_amount` / `fee_currency`: numeric amount and currency, or unknown.
- `simultaneous_submissions`: allowed, disallowed, conditional, or unknown.
- `previously_published`: policy value or unknown.
- `ai_policy`: structured policy status plus explanatory source.
- `rights_summary`: concise, source-backed summary; never replace official terms.
- `official_submission_url`: canonical destination.
- `last_verified_at`: timestamp.
- `verification_status`: verified, needs_review, stale, or disputed.

## Source Evidence

Every material claim should be traceable to evidence:

- `source_id`
- `opportunity_id`
- `source_url`
- `source_type` (official_guidelines, official_FAQ, official_submission_page, or secondary_reference)
- `retrieved_at`
- `published_or_updated_at` when known
- `evidence_excerpt` or structured extraction reference
- `claim_fields` supported by the source
- `verification_method`
- `reviewer` where human review occurred

Prefer official sources. Secondary sources may help discovery but must not silently override official guidelines.

## Creator Profile

Store only user-authorized profile fields, such as preferred name, biography, genres, languages, and public links. Keep private contact details separate from public author materials.

## Work Profile

Store metadata needed for matching (genre, language, word count, themes, content notes, publication status). Full manuscript text is optional sensitive content and should be stored only with explicit consent and a defined retention policy.

## Submission Record

Suggested fields:

- `creator_id`, `work_id`, `opportunity_id`
- `status`: preparing, ready, submitted, acknowledged, withdrawn, rejected, accepted, or unknown
- `submitted_at`, `response_at`
- `submission_reference` (avoid storing credentials)
- `materials_version`
- `consent_record_id`
- `notes` (private to the creator)

## Data quality rules

- Unknown is not equivalent to false.
- Every deadline must preserve timezone or explicitly indicate that it is unknown.
- Every status claim must have a verification timestamp.
- Rights and AI policy summaries require official source evidence.
- Do not expose private creator or submission data through public opportunity endpoints.
