/**
 * Domain types for WaveHunter's Local-Only Submission Tracker & Conflict Engine.
 *
 * Privacy invariant:
 * - Tracked works store ONLY non-manuscript metadata (title/working code, genre,
 *   word count, language, previously-published flag, AI-disclosure flag, brief
 *   logistical notes). Manuscript body text is NEVER accepted, stored, or exported.
 */

import type { Genre } from '../domain/opportunity';

export const TRACKER_STORAGE_KEY = 'wavehunter.submissionTracker.v1';
export const TRACKER_STORAGE_VERSION = 1;
export const TRACKER_EXPORT_SCHEMA = 'wavehunter-submission-tracker/v1';

/** Lifecycle states for a single submission of a work to an opportunity. */
export type SubmissionStatus =
  | 'planned'
  | 'submitted'
  | 'under_review'
  | 'shortlisted'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'
  | 'expired_no_response';

export const SUBMISSION_STATUSES: readonly SubmissionStatus[] = [
  'planned',
  'submitted',
  'under_review',
  'shortlisted',
  'accepted',
  'rejected',
  'withdrawn',
  'expired_no_response',
];

/** Statuses that represent a work currently under active consideration at a publisher. */
export const ACTIVE_SUBMISSION_STATUSES: ReadonlySet<SubmissionStatus> = new Set<SubmissionStatus>([
  'submitted',
  'under_review',
  'shortlisted',
]);

/** Terminal statuses where a submission is no longer actively under review. */
export const TERMINAL_SUBMISSION_STATUSES: ReadonlySet<SubmissionStatus> =
  new Set<SubmissionStatus>(['accepted', 'rejected', 'withdrawn', 'expired_no_response']);

/** AI assistance declaration for a work (metadata only). */
export type WorkAiDisclosure = 'none' | 'editing_only' | 'assisted_drafting' | 'unspecified';

export const WORK_AI_DISCLOSURES: readonly WorkAiDisclosure[] = [
  'none',
  'editing_only',
  'assisted_drafting',
  'unspecified',
];

/** Metadata-only portfolio record for a writer's work. Never contains prose/manuscript text. */
export interface TrackedWork {
  readonly id: string;
  /** Working title or code name (max 160 chars). */
  readonly title: string;
  readonly genre: Genre;
  readonly wordCount: number;
  /** BCP-47 language tag (e.g. "en", "en-US"). */
  readonly language: string;
  readonly previouslyPublished: boolean;
  readonly aiDisclosure: WorkAiDisclosure;
  /** Optional short logistical note (max 400 chars; never manuscript prose). */
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A single submission record linking a TrackedWork to a catalog or external opportunity. */
export interface SubmissionRecord {
  readonly id: string;
  readonly workId: string;
  /** Catalog opportunity ID, or `external:<slug>` for custom external publishers. */
  readonly opportunityId: string;
  readonly publisherName: string;
  readonly opportunityTitle: string;
  readonly officialUrl?: string;
  readonly status: SubmissionStatus;
  /** ISO 8601 date or timestamp when planned or submitted. */
  readonly submittedAt?: string;
  /** ISO 8601 date or timestamp when a decision/withdrawal occurred. */
  readonly decidedAt?: string;
  /** Expected response window in days (optional user override or catalog estimate). */
  readonly expectedResponseDays?: number;
  /** Optional fee paid in minor/decimal units + ISO-4217 currency. */
  readonly feePaidAmount?: number;
  readonly feePaidCurrency?: string;
  /** Optional rights exclusivity end date (ISO 8601 date) when accepted. */
  readonly rightsExclusivityUntil?: string;
  /** Optional short logistical note (max 400 chars). */
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Complete local-only tracker state. */
export interface TrackerState {
  readonly works: readonly TrackedWork[];
  readonly submissions: readonly SubmissionRecord[];
}

/** Versioned persistence envelope stored in browser localStorage. */
export interface TrackerStorageEnvelope {
  readonly version: typeof TRACKER_STORAGE_VERSION;
  readonly works: readonly TrackedWork[];
  readonly submissions: readonly SubmissionRecord[];
}

/** Portable JSON backup/export envelope. */
export interface TrackerExportPackage {
  readonly schema: typeof TRACKER_EXPORT_SCHEMA;
  readonly exportedAt: string;
  readonly manuscriptTextIncluded: false;
  readonly works: readonly TrackedWork[];
  readonly submissions: readonly SubmissionRecord[];
}

/** Severity of a detected submission conflict or alert. */
export type ConflictSeverity = 'blocking' | 'warning' | 'info';

/** Kind of conflict detected by the deterministic conflict engine. */
export type ConflictKind =
  | 'simultaneous_prohibited_by_target'
  | 'simultaneous_prohibited_by_active_market'
  | 'simultaneous_policy_unknown'
  | 'duplicate_active_submission'
  | 'withdrawal_required_after_acceptance'
  | 'reprint_disallowed_after_acceptance'
  | 'rights_exclusivity_window_active'
  | 'overdue_response_query_eligible';

export interface TrackerConflict {
  readonly id: string;
  readonly kind: ConflictKind;
  readonly severity: ConflictSeverity;
  readonly workId: string;
  readonly workTitle: string;
  readonly targetOpportunityId?: string;
  readonly relatedSubmissionIds: readonly string[];
  readonly messageEn: string;
  readonly messageZh: string;
  readonly actionEn: string;
  readonly actionZh: string;
}

/** Structured obligation to withdraw sibling submissions after an acceptance. */
export interface WithdrawalObligation {
  readonly workId: string;
  readonly workTitle: string;
  readonly acceptedSubmissionId: string;
  readonly acceptedPublisher: string;
  readonly acceptedAt?: string;
  readonly pendingSubmissionsToWithdraw: readonly {
    readonly submissionId: string;
    readonly opportunityId: string;
    readonly publisherName: string;
    readonly opportunityTitle: string;
    readonly submittedAt?: string;
    readonly officialUrl?: string;
  }[];
}

/** Overdue submission alert when elapsed days exceed evidenced/expected response window. */
export interface OverdueQueryAlert {
  readonly submissionId: string;
  readonly workId: string;
  readonly workTitle: string;
  readonly publisherName: string;
  readonly opportunityTitle: string;
  readonly submittedAt: string;
  readonly daysElapsed: number;
  readonly expectedResponseDays: number;
  readonly overdueByDays: number;
  readonly officialUrl?: string;
}

/** Pre-submission safety check for pairing a specific work with a candidate opportunity. */
export interface CandidateSubmissionCheck {
  readonly workId: string;
  readonly opportunityId: string;
  readonly canSubmitSafely: boolean;
  readonly conflicts: readonly TrackerConflict[];
}

/** Budget summary grouped by currency. */
export interface CurrencyFeeSummary {
  readonly currency: string;
  readonly totalPaid: number;
  readonly paidSubmissionCount: number;
  readonly freeSubmissionCount: number;
}

/** Response-time statistics across decided submissions. */
export interface ResponseTimeStats {
  readonly sampleSize: number;
  readonly minDays: number | null;
  readonly medianDays: number | null;
  readonly meanDays: number | null;
  readonly maxDays: number | null;
}

/** Upcoming deadline entry for a planned submission. */
export interface UpcomingDeadlineItem {
  readonly submissionId: string;
  readonly workId: string;
  readonly workTitle: string;
  readonly opportunityId: string;
  readonly publisherName: string;
  readonly opportunityTitle: string;
  readonly deadlineAt: string;
  readonly daysRemaining: number;
}

/** Aggregate analytics across the user's local submission log. */
export interface TrackerAnalytics {
  readonly totalWorks: number;
  readonly totalSubmissions: number;
  readonly activeCount: number;
  readonly statusCounts: Readonly<Record<SubmissionStatus, number>>;
  readonly genreCounts: Readonly<Record<Genre, number>>;
  readonly feeSummaries: readonly CurrencyFeeSummary[];
  readonly responseTimeStats: ResponseTimeStats;
  readonly acceptanceRatePercent: number | null;
  readonly upcomingDeadlines: readonly UpcomingDeadlineItem[];
}
