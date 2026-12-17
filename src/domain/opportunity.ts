/**
 * Domain contracts for literary submission opportunities.
 *
 * The model follows docs/DATA_MODEL.md. Every value that can be unknown is
 * modeled as an explicit discriminated union so that "unknown" can never be
 * silently coerced into a fabricated value (for example a guessed deadline or
 * a defaulted fee). See docs/decisions/ADR-0002-source-provenance.md.
 */

/** Supported kinds of submission call. */
export type OpportunityType = 'magazine' | 'publisher' | 'contest' | 'anthology' | 'other';

/** Lifecycle status of an opportunity. `unknown` is a first-class state. */
export type OpportunityStatus = 'open' | 'closed' | 'paused' | 'unknown';

/** Freshness of the record's verification, independent of its status. */
export type VerificationStatus = 'verified' | 'needs_review' | 'stale' | 'disputed';

/** How a source was classified when evidence was collected. */
export type SourceType =
  'official_guidelines' | 'official_faq' | 'official_submission_page' | 'secondary_reference';

/** Whether simultaneous (multiple-market) submissions are permitted. */
export type SimultaneousSubmissionPolicy = 'allowed' | 'disallowed' | 'conditional' | 'unknown';

/** Normalized literary genre identifier. */
export type Genre =
  'fiction' | 'poetry' | 'nonfiction' | 'translation' | 'flash' | 'speculative' | 'literary';

/** A field that is either a known value or explicitly unknown. */
export type Known<T> = { readonly kind: 'known'; readonly value: T };
export type Unknown = { readonly kind: 'unknown' };
export type TriState<T> = Known<T> | Unknown;

/**
 * A deadline that preserves its IANA timezone. When the deadline is unknown it
 * carries no fabricated date or timezone.
 */
export type Deadline =
  | {
      readonly kind: 'known';
      /** ISO 8601 instant, e.g. "2026-03-31T23:59:00Z". */
      readonly at: string;
      /** IANA timezone the deadline is expressed in, e.g. "America/New_York". */
      readonly timezone: string;
    }
  | { readonly kind: 'unknown' };

/** Word-count bounds. Either bound may be absent when the source is silent. */
export type WordCountLimit =
  | {
      readonly kind: 'known';
      readonly min: number | null;
      readonly max: number | null;
    }
  | { readonly kind: 'unknown' };

/** Submission fee. A known amount carries its ISO-4217 currency code. */
export type SubmissionFee =
  | { readonly kind: 'known'; readonly amount: number; readonly currency: string }
  | { readonly kind: 'unknown' };

/**
 * Structured AI-use policy. `status` records the policy value; the summary and
 * source URL point back to the evidence. `unknown` means the policy was not
 * found and must not be displayed as "allowed".
 */
export type AiPolicy = {
  readonly status: 'allowed' | 'disallowed' | 'conditional' | 'unknown';
  readonly summary?: string;
  readonly sourceUrl?: string;
};

/** A single piece of source evidence supporting a claim. */
export interface SourceEvidence {
  readonly sourceId: string;
  readonly sourceUrl: string;
  readonly sourceType: SourceType;
  /** ISO 8601 instant when the evidence was retrieved. */
  readonly retrievedAt: string;
  /** ISO 8601 date/instant when the source was published or updated, if known. */
  readonly publishedOrUpdatedAt?: string;
  /** Field names this evidence supports. */
  readonly claimFields: readonly string[];
  readonly verificationMethod: string;
  /**
   * Short verbatim excerpt from the source supporting the claimed fields.
   * Required for the eligibility engine to treat the evidence as sufficient
   * for a pass/fail conclusion; evidence without an excerpt yields `unknown`.
   * See docs/DATA_MODEL.md ("Evidence record").
   */
  readonly excerpt?: string;
}

/** A fully-typed opportunity record. */
export interface Opportunity {
  readonly id: string;
  readonly publisher: string;
  readonly title: string;
  readonly opportunityType: OpportunityType;
  readonly status: OpportunityStatus;
  readonly genres: readonly Genre[];
  readonly languages: readonly string[];
  readonly deadline: Deadline;
  readonly wordCount: WordCountLimit;
  readonly fee: SubmissionFee;
  readonly simultaneousSubmissions: SimultaneousSubmissionPolicy;
  /** Whether previously-published work is accepted; `unknown` when unstated. */
  readonly previouslyPublished: TriState<boolean>;
  readonly aiPolicy: AiPolicy;
  readonly rightsSummary: string;
  readonly officialSubmissionUrl: string;
  /** ISO 8601 instant of the most recent verification pass. */
  readonly lastVerifiedAt: string;
  readonly verificationStatus: VerificationStatus;
  readonly submissionRequirementsSummary: string;
  readonly evidence: readonly SourceEvidence[];
}

/**
 * Provenance of the catalog itself. The first slice ships synthetic demo data
 * that must never be mistaken for verified live listings.
 */
export interface CatalogProvenance {
  readonly kind: 'synthetic_demo' | 'verified_live';
  readonly note: string;
}

/** A catalog bundle pairs records with their provenance label. */
export interface OpportunityCatalog {
  readonly provenance: CatalogProvenance;
  readonly opportunities: readonly Opportunity[];
}

/** A normalized status filter value used by the UI and query parsing. */
export const OPPORTUNITY_TYPES: readonly OpportunityType[] = [
  'magazine',
  'publisher',
  'contest',
  'anthology',
  'other',
];

export const OPPORTUNITY_STATUSES: readonly OpportunityStatus[] = [
  'open',
  'closed',
  'paused',
  'unknown',
];

export const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  'verified',
  'needs_review',
  'stale',
  'disputed',
];

export const GENRES: readonly Genre[] = [
  'fiction',
  'poetry',
  'nonfiction',
  'translation',
  'flash',
  'speculative',
  'literary',
];

export const SOURCE_TYPES: readonly SourceType[] = [
  'official_guidelines',
  'official_faq',
  'official_submission_page',
  'secondary_reference',
];

export const SIMULTANEOUS_SUBMISSION_POLICIES: readonly SimultaneousSubmissionPolicy[] = [
  'allowed',
  'disallowed',
  'conditional',
  'unknown',
];

export const AI_POLICY_STATUSES: readonly AiPolicy['status'][] = [
  'allowed',
  'disallowed',
  'conditional',
  'unknown',
];
