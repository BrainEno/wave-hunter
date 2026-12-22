/**
 * Strict runtime structural validators for WaveHunter's Local Submission Tracker.
 *
 * Zero unsafe type assertions: every persisted or imported object is checked
 * field-by-field for types, enums, bounds, ISO dates, and forbidden manuscript keys.
 */

import { GENRES, type Genre } from '../domain/opportunity';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import {
  SUBMISSION_STATUSES,
  TRACKER_EXPORT_SCHEMA,
  TRACKER_STORAGE_VERSION,
  WORK_AI_DISCLOSURES,
  type SubmissionRecord,
  type SubmissionStatus,
  type TrackedWork,
  type TrackerExportPackage,
  type TrackerState,
  type WorkAiDisclosure,
} from './types';

export type TrackerValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly string[] };

const VALID_GENRES: ReadonlySet<string> = new Set(GENRES);
const VALID_STATUSES: ReadonlySet<string> = new Set(SUBMISSION_STATUSES);
const VALID_AI_DISCLOSURES: ReadonlySet<string> = new Set(WORK_AI_DISCLOSURES);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isGenre(value: unknown): value is Genre {
  return typeof value === 'string' && VALID_GENRES.has(value);
}

function isSubmissionStatus(value: unknown): value is SubmissionStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value);
}

function isWorkAiDisclosure(value: unknown): value is WorkAiDisclosure {
  return typeof value === 'string' && VALID_AI_DISCLOSURES.has(value);
}

function isValidIsoDateOrTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(value)) {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 500) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidCurrency(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value);
}

/** Validate a single metadata-only TrackedWork object. */
export function validateTrackedWork(raw: unknown): TrackerValidationResult<TrackedWork> {
  if (!isPlainRecord(raw)) {
    return { ok: false, errors: ['TrackedWork must be a JSON object.'] };
  }

  try {
    assertNoManuscriptInExport(raw, 'work');
  } catch (err) {
    return { ok: false, errors: [err instanceof Error ? err.message : String(err)] };
  }

  const errors: string[] = [];
  const rawId = raw['id'];
  const rawTitle = raw['title'];
  const rawGenre = raw['genre'];
  const rawWordCount = raw['wordCount'];
  const rawLanguage = raw['language'];
  const rawPrevPub = raw['previouslyPublished'];
  const rawAiDisclosure = raw['aiDisclosure'];
  const rawNotes = raw['notes'];
  const rawCreatedAt = raw['createdAt'];
  const rawUpdatedAt = raw['updatedAt'];

  if (!isNonEmptyString(rawId, 120)) {
    errors.push('work.id must be a non-empty string (<= 120 chars).');
  }
  if (!isNonEmptyString(rawTitle, 160)) {
    errors.push('work.title must be a non-empty string (<= 160 chars).');
  }
  if (!isGenre(rawGenre)) {
    errors.push(`work.genre must be one of: ${GENRES.join(', ')}.`);
  }
  if (
    typeof rawWordCount !== 'number' ||
    !Number.isInteger(rawWordCount) ||
    rawWordCount < 1 ||
    rawWordCount > 500_000
  ) {
    errors.push('work.wordCount must be an integer between 1 and 500000.');
  }
  if (!isNonEmptyString(rawLanguage, 32)) {
    errors.push('work.language must be a non-empty string (<= 32 chars).');
  }
  if (typeof rawPrevPub !== 'boolean') {
    errors.push('work.previouslyPublished must be a boolean.');
  }
  if (!isWorkAiDisclosure(rawAiDisclosure)) {
    errors.push(`work.aiDisclosure must be one of: ${WORK_AI_DISCLOSURES.join(', ')}.`);
  }
  if (rawNotes !== undefined && (typeof rawNotes !== 'string' || rawNotes.length > 400)) {
    errors.push('work.notes must be a string <= 400 chars when provided.');
  }
  if (!isValidIsoDateOrTimestamp(rawCreatedAt)) {
    errors.push('work.createdAt must be a valid ISO-8601 date or timestamp.');
  }
  if (!isValidIsoDateOrTimestamp(rawUpdatedAt)) {
    errors.push('work.updatedAt must be a valid ISO-8601 date or timestamp.');
  }

  if (
    errors.length > 0 ||
    !isNonEmptyString(rawId, 120) ||
    !isNonEmptyString(rawTitle, 160) ||
    !isGenre(rawGenre) ||
    typeof rawWordCount !== 'number' ||
    !isNonEmptyString(rawLanguage, 32) ||
    typeof rawPrevPub !== 'boolean' ||
    !isWorkAiDisclosure(rawAiDisclosure) ||
    !isValidIsoDateOrTimestamp(rawCreatedAt) ||
    !isValidIsoDateOrTimestamp(rawUpdatedAt)
  ) {
    return { ok: false, errors };
  }

  const work: TrackedWork = {
    id: rawId.trim(),
    title: rawTitle.trim(),
    genre: rawGenre,
    wordCount: rawWordCount,
    language: rawLanguage.trim(),
    previouslyPublished: rawPrevPub,
    aiDisclosure: rawAiDisclosure,
    ...(typeof rawNotes === 'string' && rawNotes.trim().length > 0
      ? { notes: rawNotes.trim() }
      : {}),
    createdAt: rawCreatedAt,
    updatedAt: rawUpdatedAt,
  };

  return { ok: true, value: work };
}

/** Validate a single SubmissionRecord object. */
export function validateSubmissionRecord(
  raw: unknown,
  knownWorkIds?: ReadonlySet<string>,
): TrackerValidationResult<SubmissionRecord> {
  if (!isPlainRecord(raw)) {
    return { ok: false, errors: ['SubmissionRecord must be a JSON object.'] };
  }

  try {
    assertNoManuscriptInExport(raw, 'submission');
  } catch (err) {
    return { ok: false, errors: [err instanceof Error ? err.message : String(err)] };
  }

  const errors: string[] = [];
  const rawId = raw['id'];
  const rawWorkId = raw['workId'];
  const rawOppId = raw['opportunityId'];
  const rawPublisher = raw['publisherName'];
  const rawOppTitle = raw['opportunityTitle'];
  const rawUrl = raw['officialUrl'];
  const rawStatus = raw['status'];
  const rawSubmittedAt = raw['submittedAt'];
  const rawDecidedAt = raw['decidedAt'];
  const rawExpectedDays = raw['expectedResponseDays'];
  const rawFeeAmount = raw['feePaidAmount'];
  const rawFeeCurrency = raw['feePaidCurrency'];
  const rawExclusivity = raw['rightsExclusivityUntil'];
  const rawNotes = raw['notes'];
  const rawCreatedAt = raw['createdAt'];
  const rawUpdatedAt = raw['updatedAt'];

  if (!isNonEmptyString(rawId, 120)) {
    errors.push('submission.id must be a non-empty string (<= 120 chars).');
  }
  if (!isNonEmptyString(rawWorkId, 120)) {
    errors.push('submission.workId must be a non-empty string (<= 120 chars).');
  } else if (knownWorkIds !== undefined && !knownWorkIds.has(rawWorkId.trim())) {
    errors.push(`submission.workId "${rawWorkId}" does not reference any existing TrackedWork.`);
  }
  if (!isNonEmptyString(rawOppId, 160)) {
    errors.push('submission.opportunityId must be a non-empty string (<= 160 chars).');
  }
  if (!isNonEmptyString(rawPublisher, 160)) {
    errors.push('submission.publisherName must be a non-empty string (<= 160 chars).');
  }
  if (!isNonEmptyString(rawOppTitle, 200)) {
    errors.push('submission.opportunityTitle must be a non-empty string (<= 200 chars).');
  }
  if (rawUrl !== undefined && !isValidHttpUrl(rawUrl)) {
    errors.push('submission.officialUrl must be a valid http/https URL when provided.');
  }
  if (!isSubmissionStatus(rawStatus)) {
    errors.push(`submission.status must be one of: ${SUBMISSION_STATUSES.join(', ')}.`);
  }
  if (rawSubmittedAt !== undefined && !isValidIsoDateOrTimestamp(rawSubmittedAt)) {
    errors.push('submission.submittedAt must be a valid ISO-8601 date or timestamp.');
  }
  if (rawDecidedAt !== undefined && !isValidIsoDateOrTimestamp(rawDecidedAt)) {
    errors.push('submission.decidedAt must be a valid ISO-8601 date or timestamp.');
  }
  if (
    rawExpectedDays !== undefined &&
    (typeof rawExpectedDays !== 'number' ||
      !Number.isInteger(rawExpectedDays) ||
      rawExpectedDays < 1 ||
      rawExpectedDays > 1095)
  ) {
    errors.push('submission.expectedResponseDays must be an integer between 1 and 1095.');
  }
  if (
    rawFeeAmount !== undefined &&
    (typeof rawFeeAmount !== 'number' ||
      !Number.isFinite(rawFeeAmount) ||
      rawFeeAmount < 0 ||
      rawFeeAmount > 10_000)
  ) {
    errors.push('submission.feePaidAmount must be a finite number between 0 and 10000.');
  }
  if (rawFeeCurrency !== undefined && !isValidCurrency(rawFeeCurrency)) {
    errors.push('submission.feePaidCurrency must be a 3-letter uppercase ISO-4217 code.');
  }
  if (typeof rawFeeAmount === 'number' && rawFeeAmount > 0 && rawFeeCurrency === undefined) {
    errors.push('submission.feePaidCurrency is required when feePaidAmount > 0.');
  }
  if (rawExclusivity !== undefined && !isValidIsoDateOrTimestamp(rawExclusivity)) {
    errors.push('submission.rightsExclusivityUntil must be a valid ISO-8601 date or timestamp.');
  }
  if (rawNotes !== undefined && (typeof rawNotes !== 'string' || rawNotes.length > 400)) {
    errors.push('submission.notes must be a string <= 400 chars when provided.');
  }
  if (!isValidIsoDateOrTimestamp(rawCreatedAt)) {
    errors.push('submission.createdAt must be a valid ISO-8601 date or timestamp.');
  }
  if (!isValidIsoDateOrTimestamp(rawUpdatedAt)) {
    errors.push('submission.updatedAt must be a valid ISO-8601 date or timestamp.');
  }

  if (
    errors.length > 0 ||
    !isNonEmptyString(rawId, 120) ||
    !isNonEmptyString(rawWorkId, 120) ||
    !isNonEmptyString(rawOppId, 160) ||
    !isNonEmptyString(rawPublisher, 160) ||
    !isNonEmptyString(rawOppTitle, 200) ||
    !isSubmissionStatus(rawStatus) ||
    !isValidIsoDateOrTimestamp(rawCreatedAt) ||
    !isValidIsoDateOrTimestamp(rawUpdatedAt)
  ) {
    return { ok: false, errors };
  }

  const record: SubmissionRecord = {
    id: rawId.trim(),
    workId: rawWorkId.trim(),
    opportunityId: rawOppId.trim(),
    publisherName: rawPublisher.trim(),
    opportunityTitle: rawOppTitle.trim(),
    ...(isValidHttpUrl(rawUrl) ? { officialUrl: rawUrl.trim() } : {}),
    status: rawStatus,
    ...(isValidIsoDateOrTimestamp(rawSubmittedAt) ? { submittedAt: rawSubmittedAt } : {}),
    ...(isValidIsoDateOrTimestamp(rawDecidedAt) ? { decidedAt: rawDecidedAt } : {}),
    ...(typeof rawExpectedDays === 'number' ? { expectedResponseDays: rawExpectedDays } : {}),
    ...(typeof rawFeeAmount === 'number' ? { feePaidAmount: rawFeeAmount } : {}),
    ...(isValidCurrency(rawFeeCurrency) ? { feePaidCurrency: rawFeeCurrency } : {}),
    ...(isValidIsoDateOrTimestamp(rawExclusivity)
      ? { rightsExclusivityUntil: rawExclusivity }
      : {}),
    ...(typeof rawNotes === 'string' && rawNotes.trim().length > 0
      ? { notes: rawNotes.trim() }
      : {}),
    createdAt: rawCreatedAt,
    updatedAt: rawUpdatedAt,
  };

  return { ok: true, value: record };
}

/** Validate a versioned portable JSON export/import package fail-closed. */
export function validateTrackerExportPackage(
  raw: unknown,
): TrackerValidationResult<TrackerExportPackage> {
  if (!isPlainRecord(raw)) {
    return { ok: false, errors: ['Tracker export package must be a JSON object.'] };
  }

  try {
    assertNoManuscriptInExport(raw, 'trackerExport');
  } catch (err) {
    return { ok: false, errors: [err instanceof Error ? err.message : String(err)] };
  }

  const errors: string[] = [];
  const rawSchema = raw['schema'];
  const rawExportedAt = raw['exportedAt'];
  const rawManuscript = raw['manuscriptTextIncluded'];
  const rawWorks = raw['works'];
  const rawSubmissions = raw['submissions'];

  if (rawSchema !== TRACKER_EXPORT_SCHEMA) {
    errors.push(`schema must be "${TRACKER_EXPORT_SCHEMA}".`);
  }
  if (!isValidIsoDateOrTimestamp(rawExportedAt)) {
    errors.push('exportedAt must be a valid ISO-8601 timestamp.');
  }
  if (rawManuscript !== false) {
    errors.push('manuscriptTextIncluded must be explicitly false.');
  }
  if (!Array.isArray(rawWorks)) {
    errors.push('works must be an array.');
  }
  if (!Array.isArray(rawSubmissions)) {
    errors.push('submissions must be an array.');
  }

  if (
    errors.length > 0 ||
    !isValidIsoDateOrTimestamp(rawExportedAt) ||
    !Array.isArray(rawWorks) ||
    !Array.isArray(rawSubmissions)
  ) {
    return { ok: false, errors };
  }

  const works: TrackedWork[] = [];
  const seenWorkIds = new Set<string>();
  for (let i = 0; i < rawWorks.length; i++) {
    const res = validateTrackedWork(rawWorks[i]);
    if (!res.ok) {
      errors.push(...res.errors.map((e) => `works[${i}]: ${e}`));
    } else if (seenWorkIds.has(res.value.id)) {
      errors.push(`works[${i}]: duplicate work id "${res.value.id}".`);
    } else {
      seenWorkIds.add(res.value.id);
      works.push(res.value);
    }
  }

  const submissions: SubmissionRecord[] = [];
  const seenSubmissionIds = new Set<string>();
  for (let i = 0; i < rawSubmissions.length; i++) {
    const res = validateSubmissionRecord(rawSubmissions[i], seenWorkIds);
    if (!res.ok) {
      errors.push(...res.errors.map((e) => `submissions[${i}]: ${e}`));
    } else if (seenSubmissionIds.has(res.value.id)) {
      errors.push(`submissions[${i}]: duplicate submission id "${res.value.id}".`);
    } else {
      seenSubmissionIds.add(res.value.id);
      submissions.push(res.value);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      schema: TRACKER_EXPORT_SCHEMA,
      exportedAt: rawExportedAt,
      manuscriptTextIncluded: false,
      works,
      submissions,
    },
  };
}

/**
 * Recover valid works and submissions from a versioned localStorage envelope,
 * skipping corrupt individual entries without crashing or discarding sibling valid records.
 * Unknown future versions are ignored safely.
 */
export function recoverTrackerStateFromStorage(raw: unknown): {
  readonly state: TrackerState;
  readonly skippedWorks: number;
  readonly skippedSubmissions: number;
  readonly ignoredUnknownVersion: boolean;
} {
  if (!isPlainRecord(raw)) {
    return {
      state: { works: [], submissions: [] },
      skippedWorks: 0,
      skippedSubmissions: 0,
      ignoredUnknownVersion: false,
    };
  }

  const rawVersion = raw['version'];
  if (rawVersion !== TRACKER_STORAGE_VERSION) {
    return {
      state: { works: [], submissions: [] },
      skippedWorks: 0,
      skippedSubmissions: 0,
      ignoredUnknownVersion: rawVersion !== undefined,
    };
  }

  const works: TrackedWork[] = [];
  const seenWorkIds = new Set<string>();
  let skippedWorks = 0;

  const rawWorks = raw['works'];
  if (Array.isArray(rawWorks)) {
    for (const candidate of rawWorks) {
      const res = validateTrackedWork(candidate);
      if (res.ok && !seenWorkIds.has(res.value.id)) {
        seenWorkIds.add(res.value.id);
        works.push(res.value);
      } else {
        skippedWorks += 1;
      }
    }
  }

  const submissions: SubmissionRecord[] = [];
  const seenSubIds = new Set<string>();
  let skippedSubmissions = 0;

  const rawSubmissions = raw['submissions'];
  if (Array.isArray(rawSubmissions)) {
    for (const candidate of rawSubmissions) {
      const res = validateSubmissionRecord(candidate, seenWorkIds);
      if (res.ok && !seenSubIds.has(res.value.id)) {
        seenSubIds.add(res.value.id);
        submissions.push(res.value);
      } else {
        skippedSubmissions += 1;
      }
    }
  }

  return {
    state: { works, submissions },
    skippedWorks,
    skippedSubmissions,
    ignoredUnknownVersion: false,
  };
}
