/**
 * Runtime validation for untrusted input.
 *
 * TypeScript types describe shape but do not validate it. Every value that
 * crosses a trust boundary (imported opportunity records, URL parameters,
 * user filters, agent tool arguments, external API responses) must be
 * validated here before it is used. Validators return a discriminated
 * `ValidationResult` and collect actionable, path-scoped errors.
 *
 * See docs/TYPESCRIPT_STANDARDS.md ("Runtime validation") and
 * docs/DATA_MODEL.md ("Data quality rules").
 */

import type {
  AiPolicy,
  CatalogProvenance,
  Deadline,
  Genre,
  Opportunity,
  SourceEvidence,
  SubmissionFee,
  WordCountLimit,
} from './opportunity';
import {
  GENRES,
  OPPORTUNITY_STATUSES,
  OPPORTUNITY_TYPES,
  VERIFICATION_STATUSES,
} from './opportunity';

/** A single field-scoped validation failure. */
export interface ValidationError {
  readonly path: string;
  readonly message: string;
}

/** Discriminated outcome of a validation run. */
export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly ValidationError[] };

/** Accumulator passed to field helpers so one pass collects all errors. */
type ErrorSink = ValidationError[];

export function success<T>(value: T): ValidationResult<T> {
  return { ok: true, value };
}

export function failure<T>(errors: readonly ValidationError[]): ValidationResult<T> {
  return { ok: false, errors };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string, sink: ErrorSink): void {
  sink.push({ path, message });
}

function readString(
  record: Record<string, unknown>,
  key: string,
  sink: ErrorSink,
): string | undefined {
  const value = record[key];
  if (typeof value !== 'string') {
    fail(key, `Expected a string but received ${describe(value)}.`, sink);
    return undefined;
  }
  return value;
}

function readOptionalString(
  record: Record<string, unknown>,
  key: string,
  sink: ErrorSink,
): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    fail(key, `Expected a string or absent but received ${describe(value)}.`, sink);
    return undefined;
  }
  return value;
}

function readStringArray(
  record: Record<string, unknown>,
  key: string,
  sink: ErrorSink,
): readonly string[] | undefined {
  const value = record[key];
  if (!Array.isArray(value)) {
    fail(key, `Expected an array of strings but received ${describe(value)}.`, sink);
    return undefined;
  }
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      fail(`${key}[]`, `Expected a string but received ${describe(item)}.`, sink);
      return undefined;
    }
    out.push(item);
  }
  return out;
}

/**
 * Read a value that must be one of a fixed set of string literals.
 *
 * The runtime `includes` check below guarantees the returned value is a member
 * of `allowed`, which is the documented invariant that justifies the single
 * narrowing assertion (the standards permit assertions at validated boundaries).
 */
function readEnum<T extends string>(
  record: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  sink: ErrorSink,
): T | undefined {
  const value = record[key];
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    fail(key, `Expected one of [${allowed.join(', ')}] but received ${describe(value)}.`, sink);
    return undefined;
  }
  return value as T;
}

/** Read a non-empty string, rejecting empty/whitespace-only values. */
function readNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  sink: ErrorSink,
): string | undefined {
  const value = readString(record, key, sink);
  if (value === undefined) {
    return undefined;
  }
  if (value.trim().length === 0) {
    fail(key, 'Expected a non-empty string.', sink);
    return undefined;
  }
  return value;
}

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

function parseIsoInstant(value: string, path: string, sink: ErrorSink): boolean {
  if (!Number.isFinite(Date.parse(value))) {
    fail(path, `Expected a valid ISO 8601 instant but received ${JSON.stringify(value)}.`, sink);
    return false;
  }
  return true;
}

function parseDeadline(record: Record<string, unknown>, sink: ErrorSink): Deadline | undefined {
  const kind = record['kind'];
  if (kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (kind !== 'known') {
    fail('deadline.kind', `Expected "known" or "unknown" but received ${describe(kind)}.`, sink);
    return undefined;
  }
  const at = record['at'];
  const timezone = record['timezone'];
  if (typeof at !== 'string') {
    fail('deadline.at', `Expected an ISO 8601 instant string but received ${describe(at)}.`, sink);
  }
  if (typeof timezone !== 'string' || timezone.trim().length === 0) {
    fail('deadline.timezone', 'Expected a non-empty IANA timezone string.', sink);
  }
  if (typeof at === 'string' && !parseIsoInstant(at, 'deadline.at', sink)) {
    // Already reported above.
  }
  if (typeof at !== 'string' || typeof timezone !== 'string') {
    return undefined;
  }
  return { kind: 'known', at, timezone };
}

function parseWordCount(
  record: Record<string, unknown>,
  sink: ErrorSink,
): WordCountLimit | undefined {
  const kind = record['kind'];
  if (kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (kind !== 'known') {
    fail('wordCount.kind', `Expected "known" or "unknown" but received ${describe(kind)}.`, sink);
    return undefined;
  }
  const min = record['min'];
  const max = record['max'];
  let minValue: number | null | undefined;
  let maxValue: number | null | undefined;
  if (min === null || min === undefined) {
    minValue = null;
  } else if (typeof min === 'number' && Number.isFinite(min)) {
    minValue = min;
  } else {
    fail('wordCount.min', `Expected a number or null but received ${describe(min)}.`, sink);
  }
  if (max === null || max === undefined) {
    maxValue = null;
  } else if (typeof max === 'number' && Number.isFinite(max)) {
    maxValue = max;
  } else {
    fail('wordCount.max', `Expected a number or null but received ${describe(max)}.`, sink);
  }
  if (minValue === undefined || maxValue === undefined) {
    return undefined;
  }
  if (minValue !== null && maxValue !== null && minValue > maxValue) {
    fail('wordCount', 'Minimum word count must not exceed maximum word count.', sink);
    return undefined;
  }
  return { kind: 'known', min: minValue, max: maxValue };
}

function parseFee(record: Record<string, unknown>, sink: ErrorSink): SubmissionFee | undefined {
  const kind = record['kind'];
  if (kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (kind !== 'known') {
    fail('fee.kind', `Expected "known" or "unknown" but received ${describe(kind)}.`, sink);
    return undefined;
  }
  const amount = record['amount'];
  const currency = record['currency'];
  let amountValue: number | undefined;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    fail('fee.amount', `Expected a non-negative number but received ${describe(amount)}.`, sink);
  } else {
    amountValue = amount;
  }
  let currencyValue: string | undefined;
  if (typeof currency !== 'string' || currency.trim().length !== 3) {
    fail('fee.currency', 'Expected a 3-letter ISO-4217 currency code.', sink);
  } else {
    currencyValue = currency;
  }
  if (amountValue === undefined || currencyValue === undefined) {
    return undefined;
  }
  return { kind: 'known', amount: amountValue, currency: currencyValue.toUpperCase() };
}

function parseAiPolicy(record: Record<string, unknown>, sink: ErrorSink): AiPolicy | undefined {
  const status = readEnum(
    record,
    'status',
    ['allowed', 'disallowed', 'conditional', 'unknown'] as const,
    sink,
  );
  if (status === undefined) {
    return undefined;
  }
  const summary = readOptionalString(record, 'summary', sink);
  const sourceUrl = readOptionalString(record, 'sourceUrl', sink);
  if (status !== 'unknown' && !sourceUrl) {
    // A concrete policy claim should be traceable; warn via a validation error.
    fail('aiPolicy.sourceUrl', 'A concrete AI policy requires a source URL for provenance.', sink);
    return undefined;
  }
  return {
    status,
    ...(summary !== undefined ? { summary } : {}),
    ...(sourceUrl !== undefined ? { sourceUrl } : {}),
  };
}

function parseTriState(
  record: Record<string, unknown>,
  sink: ErrorSink,
  basePath: string,
): { kind: 'known'; value: boolean } | { kind: 'unknown' } | undefined {
  const kind = record['kind'];
  if (kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (kind !== 'known') {
    fail(`${basePath}.kind`, `Expected "known" or "unknown" but received ${describe(kind)}.`, sink);
    return undefined;
  }
  const value = record['value'];
  if (typeof value !== 'boolean') {
    fail(`${basePath}.value`, `Expected a boolean but received ${describe(value)}.`, sink);
    return undefined;
  }
  return { kind: 'known', value };
}

function parseSourceEvidence(
  record: unknown,
  path: string,
  sink: ErrorSink,
): SourceEvidence | undefined {
  if (!isRecord(record)) {
    fail(path, `Expected an object but received ${describe(record)}.`, sink);
    return undefined;
  }
  const sourceId = readNonEmptyString(record, 'sourceId', sink);
  const sourceUrl = readNonEmptyString(record, 'sourceUrl', sink);
  const sourceType = readEnum(
    record,
    'sourceType',
    [
      'official_guidelines',
      'official_faq',
      'official_submission_page',
      'secondary_reference',
    ] as const,
    sink,
  );
  const retrievedAt = readString(record, 'retrievedAt', sink);
  const publishedOrUpdatedAt = readOptionalString(record, 'publishedOrUpdatedAt', sink);
  const claimFields = readStringArray(record, 'claimFields', sink);
  const verificationMethod = readString(record, 'verificationMethod', sink);

  if (
    sourceId === undefined ||
    sourceUrl === undefined ||
    sourceType === undefined ||
    retrievedAt === undefined ||
    claimFields === undefined ||
    verificationMethod === undefined
  ) {
    return undefined;
  }
  if (
    typeof retrievedAt === 'string' &&
    !parseIsoInstant(retrievedAt, `${path}.retrievedAt`, sink)
  ) {
    return undefined;
  }
  if (
    publishedOrUpdatedAt !== undefined &&
    !parseIsoInstant(publishedOrUpdatedAt, `${path}.publishedOrUpdatedAt`, sink)
  ) {
    return undefined;
  }

  return {
    sourceId,
    sourceUrl,
    sourceType,
    retrievedAt,
    claimFields,
    verificationMethod,
    ...(publishedOrUpdatedAt !== undefined ? { publishedOrUpdatedAt } : {}),
  };
}

/** Validate a single opportunity record from an untrusted source. */
export function validateOpportunity(input: unknown): ValidationResult<Opportunity> {
  const errors: ErrorSink = [];
  if (!isRecord(input)) {
    return failure<Opportunity>([
      { path: 'opportunity', message: `Expected an object but received ${describe(input)}.` },
    ]);
  }

  const id = readNonEmptyString(input, 'id', errors);
  const publisher = readNonEmptyString(input, 'publisher', errors);
  const title = readNonEmptyString(input, 'title', errors);
  const opportunityType = readEnum(input, 'opportunityType', OPPORTUNITY_TYPES, errors);
  const status = readEnum(input, 'status', OPPORTUNITY_STATUSES, errors);
  const verificationStatus = readEnum(input, 'verificationStatus', VERIFICATION_STATUSES, errors);
  const lastVerifiedAt = readString(input, 'lastVerifiedAt', errors);
  const officialSubmissionUrl = readNonEmptyString(input, 'officialSubmissionUrl', errors);
  const rightsSummary = readString(input, 'rightsSummary', errors);
  const submissionRequirementsSummary = readString(input, 'submissionRequirementsSummary', errors);

  const genres = readGenreArray(input, 'genres', errors);
  const languages = readStringArray(input, 'languages', errors);

  const deadline = parseDeadline((input['deadline'] as Record<string, unknown>) ?? {}, errors) as
    Deadline | undefined;
  const wordCount = parseWordCount(
    (input['wordCount'] as Record<string, unknown>) ?? {},
    errors,
  ) as WordCountLimit | undefined;
  const fee = parseFee((input['fee'] as Record<string, unknown>) ?? {}, errors) as
    SubmissionFee | undefined;
  const aiPolicy = parseAiPolicy((input['aiPolicy'] as Record<string, unknown>) ?? {}, errors);
  const simultaneousSubmissions = readEnum(
    input,
    'simultaneousSubmissions',
    ['allowed', 'disallowed', 'conditional', 'unknown'] as const,
    errors,
  );
  const previouslyPublished = parseTriState(
    (input['previouslyPublished'] as Record<string, unknown>) ?? {},
    errors,
    'previouslyPublished',
  );

  const evidenceRaw = input['evidence'];
  const evidence: SourceEvidence[] = [];
  let evidenceOk = true;
  if (!Array.isArray(evidenceRaw)) {
    fail(
      'evidence',
      `Expected an array of source evidence but received ${describe(evidenceRaw)}.`,
      errors,
    );
    evidenceOk = false;
  } else {
    for (let i = 0; i < evidenceRaw.length; i += 1) {
      const parsed = parseSourceEvidence(evidenceRaw[i], `evidence[${i}]`, errors);
      if (parsed !== undefined) {
        evidence.push(parsed);
      }
    }
  }

  if (
    id === undefined ||
    publisher === undefined ||
    title === undefined ||
    opportunityType === undefined ||
    status === undefined ||
    verificationStatus === undefined ||
    lastVerifiedAt === undefined ||
    officialSubmissionUrl === undefined ||
    rightsSummary === undefined ||
    submissionRequirementsSummary === undefined ||
    genres === undefined ||
    languages === undefined ||
    deadline === undefined ||
    wordCount === undefined ||
    fee === undefined ||
    aiPolicy === undefined ||
    simultaneousSubmissions === undefined ||
    previouslyPublished === undefined ||
    !evidenceOk
  ) {
    return failure<Opportunity>(errors);
  }
  if (
    typeof lastVerifiedAt === 'string' &&
    !parseIsoInstant(lastVerifiedAt, 'lastVerifiedAt', errors)
  ) {
    return failure<Opportunity>(errors);
  }

  const opportunity: Opportunity = {
    id,
    publisher,
    title,
    opportunityType,
    status,
    genres,
    languages,
    deadline,
    wordCount,
    fee,
    simultaneousSubmissions,
    previouslyPublished,
    aiPolicy,
    rightsSummary,
    officialSubmissionUrl,
    lastVerifiedAt,
    verificationStatus,
    submissionRequirementsSummary,
    evidence,
  };
  return success(opportunity);
}

function readGenreArray(
  record: Record<string, unknown>,
  key: string,
  sink: ErrorSink,
): readonly Genre[] | undefined {
  const value = record[key];
  if (!Array.isArray(value)) {
    fail(key, `Expected an array of genres but received ${describe(value)}.`, sink);
    return undefined;
  }
  const out: Genre[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !(GENRES as readonly string[]).includes(item)) {
      fail(
        `${key}[]`,
        `Expected one of [${GENRES.join(', ')}] but received ${describe(item)}.`,
        sink,
      );
      return undefined;
    }
    out.push(item as Genre);
  }
  return out;
}

/** A validated catalog bundle: provenance label plus validated records. */
export interface ValidatedCatalog {
  readonly provenance: CatalogProvenance;
  readonly opportunities: readonly Opportunity[];
}

/** Validate a whole catalog bundle, including its provenance label. */
export function validateCatalog(input: unknown): ValidationResult<ValidatedCatalog> {
  const errors: ErrorSink = [];
  if (!isRecord(input)) {
    return failure<ValidatedCatalog>([
      { path: 'catalog', message: `Expected an object but received ${describe(input)}.` },
    ]);
  }
  const provenance = parseProvenance(
    (input['provenance'] as Record<string, unknown>) ?? {},
    errors,
  );
  const rawOpportunities = input['opportunities'];
  if (!Array.isArray(rawOpportunities)) {
    fail(
      'opportunities',
      `Expected an array of opportunities but received ${describe(rawOpportunities)}.`,
      errors,
    );
    return failure<ValidatedCatalog>(errors);
  }
  const opportunities: Opportunity[] = [];
  for (let i = 0; i < rawOpportunities.length; i += 1) {
    const result = validateOpportunity(rawOpportunities[i]);
    if (result.ok) {
      opportunities.push(result.value);
    } else {
      for (const error of result.errors) {
        fail(`opportunities[${i}].${error.path}`, error.message, errors);
      }
    }
  }
  if (provenance === undefined) {
    return failure<ValidatedCatalog>(errors);
  }
  return success<ValidatedCatalog>({ provenance, opportunities });
}

function parseProvenance(
  record: Record<string, unknown>,
  sink: ErrorSink,
): CatalogProvenance | undefined {
  const kind = readEnum(record, 'kind', ['synthetic_demo', 'verified_live'] as const, sink);
  const note = readNonEmptyString(record, 'note', sink);
  if (kind === undefined || note === undefined) {
    return undefined;
  }
  return { kind, note };
}

/** Validate a list of raw opportunity payloads and return only the valid ones. */
export function validateOpportunities(input: unknown): ValidationResult<Opportunity[]> {
  const errors: ErrorSink = [];
  if (!Array.isArray(input)) {
    return failure<Opportunity[]>([
      { path: 'opportunities', message: `Expected an array but received ${describe(input)}.` },
    ]);
  }
  const out: Opportunity[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const result = validateOpportunity(input[i]);
    if (result.ok) {
      out.push(result.value);
    } else {
      for (const error of result.errors) {
        fail(`[${i}].${error.path}`, error.message, errors);
      }
    }
  }
  if (errors.length > 0) {
    return failure<Opportunity[]>(errors);
  }
  return success(out);
}
