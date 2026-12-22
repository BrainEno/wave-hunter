/**
 * Runtime validation for untrusted input.
 *
 * TypeScript types describe shape but do not validate it. Every value that
 * crosses a trust boundary (imported opportunity records, URL parameters,
 * user filters, agent tool arguments, external API responses) must be
 * validated here before it is used. Validators return a discriminated
 * `ValidationResult` and collect actionable, path-scoped errors.
 *
 * Design rules (see docs/TYPESCRIPT_STANDARDS.md and docs/DATA_MODEL.md):
 * - Enum values are compared against the real allowed set; an illegal value is
 *   an error, never coerced into a type and allowed to continue.
 * - No `as` assertion is used to bypass an external-input check. Where a
 *   narrowed value is needed, the runtime check selects the matching member so
 *   the type is earned, not asserted.
 * - URLs are validated with the URL API and restricted to http/https.
 * - ISO 8601 instants and IANA timezones are validated explicitly.
 * - Missing fields, explicit unknown, and empty values are distinguished.
 * - Internally contradictory records are rejected.
 * - Malformed evidence is never silently dropped; it fails the record.
 *
 * See docs/decisions/ADR-0002-source-provenance.md.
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
  SIMULTANEOUS_SUBMISSION_POLICIES,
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

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

/* ------------------------------------------------------------------ *
 * Primitive readers (no type assertions; narrowing is earned at read) *
 * ------------------------------------------------------------------ */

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
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    fail(key, 'Expected a string or absent but received null.', sink);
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
    if (typeof item !== 'string' || item.trim().length === 0) {
      fail(`${key}[]`, `Expected a non-empty string but received ${describe(item)}.`, sink);
      return undefined;
    }
    out.push(item);
  }
  return out;
}

/**
 * Read a value that must be one of a fixed set of string literals.
 *
 * The matching member is selected from `allowed`, so the returned `T` is earned
 * by the runtime check rather than asserted with `as`.
 */
function readEnum<T extends string>(
  record: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  sink: ErrorSink,
): T | undefined {
  const value = record[key];
  if (typeof value !== 'string') {
    fail(key, `Expected one of [${allowed.join(', ')}] but received ${describe(value)}.`, sink);
    return undefined;
  }
  const match = allowed.find((candidate) => candidate === value);
  if (match === undefined) {
    fail(
      key,
      `Expected one of [${allowed.join(', ')}] but received ${JSON.stringify(value)}.`,
      sink,
    );
    return undefined;
  }
  return match;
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

/* ------------------------------------------------------------------ *
 * Format validators: URLs, ISO instants, IANA timezones              *
 * ------------------------------------------------------------------ */

const ALLOWED_URL_PROTOCOLS: readonly string[] = ['http:', 'https:'];

/**
 * Validate a URL is an absolute http(s) URL. Returns the URL string on
 * success, or `undefined` after recording a precise error.
 */
export function parseHttpUrl(value: string): URL | undefined {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return undefined;
  }
  if (!ALLOWED_URL_PROTOCOLS.includes(parsed.protocol) || parsed.hostname.length === 0)
    return undefined;
  return parsed;
}

export function isIsoInstant(value: string): boolean {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(
      value,
    );
  if (match === null || !Number.isFinite(Date.parse(value))) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const daysInMonth = monthLengths[month - 1];
  const offsetHour = match[10] === undefined ? 0 : Number(match[10]);
  const offsetMinute = match[11] === undefined ? 0 : Number(match[11]);
  return (
    month >= 1 &&
    month <= 12 &&
    daysInMonth !== undefined &&
    day >= 1 &&
    day <= daysInMonth &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    offsetHour <= 23 &&
    offsetMinute <= 59
  );
}

function readHttpUrl(value: string | undefined, path: string, sink: ErrorSink): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = parseHttpUrl(value);
  if (parsed === undefined) {
    fail(
      path,
      `Expected a valid absolute http(s) URL but received ${JSON.stringify(value)}.`,
      sink,
    );
    return undefined;
  }
  return value;
}

/** A strict ISO 8601 instant/date-time check (not Date.parse's loose parsing). */
const ISO_8601_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

function parseIsoInstant(value: string, path: string, sink: ErrorSink): boolean {
  if (!ISO_8601_PATTERN.test(value) || !isIsoInstant(value)) {
    fail(path, `Expected a valid ISO 8601 instant but received ${JSON.stringify(value)}.`, sink);
    return false;
  }
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    fail(
      path,
      `Expected a parseable ISO 8601 instant but received ${JSON.stringify(value)}.`,
      sink,
    );
    return false;
  }
  return true;
}

/** Validate an IANA timezone using the Intl API (throws when invalid). */
function isValidIanaTimezone(timezone: string): boolean {
  try {
    // Throws a RangeError for an unknown timezone identifier.
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Composite field parsers                                              *
 * ------------------------------------------------------------------ */

function parseDeadline(record: Record<string, unknown>, sink: ErrorSink): Deadline | undefined {
  const kind = record['kind'];
  if (kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (kind !== 'known') {
    fail('deadline.kind', `Expected "known" or "unknown" but received ${describe(kind)}.`, sink);
    return undefined;
  }
  const atRaw = record['at'];
  const timezoneRaw = record['timezone'];
  if (typeof atRaw !== 'string') {
    fail(
      'deadline.at',
      `Expected an ISO 8601 instant string but received ${describe(atRaw)}.`,
      sink,
    );
    return undefined;
  }
  if (typeof timezoneRaw !== 'string' || timezoneRaw.trim().length === 0) {
    fail('deadline.timezone', 'Expected a non-empty IANA timezone string.', sink);
    return undefined;
  }
  const atOk = parseIsoInstant(atRaw, 'deadline.at', sink);
  if (!atOk) {
    return undefined;
  }
  if (!isValidIanaTimezone(timezoneRaw)) {
    fail(
      'deadline.timezone',
      `Expected a valid IANA timezone but received ${JSON.stringify(timezoneRaw)}.`,
      sink,
    );
    return undefined;
  }
  return { kind: 'known', at: atRaw, timezone: timezoneRaw };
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
  } else if (typeof min === 'number' && Number.isFinite(min) && min >= 0) {
    minValue = min;
  } else {
    fail(
      'wordCount.min',
      `Expected a non-negative number or null but received ${describe(min)}.`,
      sink,
    );
  }
  if (max === null || max === undefined) {
    maxValue = null;
  } else if (typeof max === 'number' && Number.isFinite(max) && max >= 0) {
    maxValue = max;
  } else {
    fail(
      'wordCount.max',
      `Expected a non-negative number or null but received ${describe(max)}.`,
      sink,
    );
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
    currencyValue = currency.toUpperCase();
  }
  if (amountValue === undefined || currencyValue === undefined) {
    return undefined;
  }
  return { kind: 'known', amount: amountValue, currency: currencyValue };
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
  if (status !== 'unknown' && sourceUrl === undefined) {
    // A concrete policy claim is not traceable without a source URL.
    fail('aiPolicy.sourceUrl', 'A concrete AI policy requires a source URL for provenance.', sink);
    return undefined;
  }
  if (sourceUrl !== undefined) {
    readHttpUrl(sourceUrl, 'aiPolicy.sourceUrl', sink);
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
  const localErrors: ErrorSink = [];
  const sourceId = readNonEmptyString(record, 'sourceId', localErrors);
  const sourceUrl = readNonEmptyString(record, 'sourceUrl', localErrors);
  const sourceType = readEnum(
    record,
    'sourceType',
    ['official_guidelines', 'official_faq', 'official_submission_page', 'secondary_reference'],
    localErrors,
  );
  const retrievedAt = readString(record, 'retrievedAt', localErrors);
  const publishedOrUpdatedAt = readOptionalString(record, 'publishedOrUpdatedAt', localErrors);
  const claimFields = readStringArray(record, 'claimFields', localErrors);
  const verificationMethod = readNonEmptyString(record, 'verificationMethod', localErrors);
  const excerpt = readOptionalString(record, 'excerpt', localErrors);

  const validatedSourceUrl = readHttpUrl(sourceUrl, 'sourceUrl', localErrors);
  if (excerpt !== undefined && excerpt.trim().length === 0)
    localErrors.push({ path: 'excerpt', message: 'Expected a non-empty excerpt when provided.' });
  if (retrievedAt !== undefined && !isIsoInstant(retrievedAt))
    localErrors.push({
      path: 'retrievedAt',
      message: 'Expected a valid ISO 8601 instant with timezone.',
    });
  if (publishedOrUpdatedAt !== undefined && !isIsoInstant(publishedOrUpdatedAt))
    localErrors.push({
      path: 'publishedOrUpdatedAt',
      message: 'Expected a valid ISO 8601 instant with timezone.',
    });
  localErrors.forEach((error) => fail(`${path}.${error.path}`, error.message, sink));

  if (
    localErrors.length > 0 ||
    sourceId === undefined ||
    validatedSourceUrl === undefined ||
    sourceType === undefined ||
    retrievedAt === undefined ||
    claimFields === undefined ||
    verificationMethod === undefined
  ) {
    return undefined;
  }
  if (!parseIsoInstant(retrievedAt, `${path}.retrievedAt`, sink)) {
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
    sourceUrl: validatedSourceUrl,
    sourceType,
    retrievedAt,
    claimFields,
    verificationMethod,
    ...(publishedOrUpdatedAt !== undefined ? { publishedOrUpdatedAt } : {}),
    ...(excerpt !== undefined ? { excerpt } : {}),
  };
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
    if (typeof item !== 'string') {
      fail(`${key}[]`, `Expected a genre string but received ${describe(item)}.`, sink);
      return undefined;
    }
    const match = GENRES.find((genre) => genre === item);
    if (match === undefined) {
      fail(
        `${key}[]`,
        `Expected one of [${GENRES.join(', ')}] but received ${JSON.stringify(item)}.`,
        sink,
      );
      return undefined;
    }
    out.push(match);
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Record validators                                                    *
 * ------------------------------------------------------------------ */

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

  const deadlineInput = input['deadline'];
  const deadline = isRecord(deadlineInput)
    ? parseDeadline(deadlineInput, errors)
    : (fail('deadline', `Expected an object but received ${describe(deadlineInput)}.`, errors) ??
      undefined);
  const wordCountInput = input['wordCount'];
  const wordCount = isRecord(wordCountInput)
    ? parseWordCount(wordCountInput, errors)
    : (fail('wordCount', `Expected an object but received ${describe(wordCountInput)}.`, errors) ??
      undefined);
  const feeInput = input['fee'];
  const fee = isRecord(feeInput)
    ? parseFee(feeInput, errors)
    : (fail('fee', `Expected an object but received ${describe(feeInput)}.`, errors) ?? undefined);
  const aiPolicyInput = input['aiPolicy'];
  const aiPolicy = isRecord(aiPolicyInput)
    ? parseAiPolicy(aiPolicyInput, errors)
    : (fail('aiPolicy', `Expected an object but received ${describe(aiPolicyInput)}.`, errors) ??
      undefined);
  const simultaneousSubmissions = readEnum(
    input,
    'simultaneousSubmissions',
    ['allowed', 'disallowed', 'conditional', 'unknown'] as const,
    errors,
  );
  const previouslyPublishedInput = input['previouslyPublished'];
  const previouslyPublished = isRecord(previouslyPublishedInput)
    ? parseTriState(previouslyPublishedInput, errors, 'previouslyPublished')
    : (fail(
        'previouslyPublished',
        `Expected an object but received ${describe(previouslyPublishedInput)}.`,
        errors,
      ) ?? undefined);

  // The official submission URL must be a real http(s) URL.
  const validatedSubmissionUrl = readHttpUrl(
    officialSubmissionUrl,
    'officialSubmissionUrl',
    errors,
  );

  // Evidence: never silently drop malformed entries.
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
      } else {
        evidenceOk = false;
      }
    }
  }

  // Cross-field contradiction: a record marked "verified" must carry evidence.
  if (verificationStatus === 'verified' && evidence.length === 0) {
    fail(
      'evidence',
      'A record marked "verified" must carry at least one source evidence record.',
      errors,
    );
  }

  if (
    id === undefined ||
    publisher === undefined ||
    title === undefined ||
    opportunityType === undefined ||
    status === undefined ||
    verificationStatus === undefined ||
    lastVerifiedAt === undefined ||
    validatedSubmissionUrl === undefined ||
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
    !evidenceOk ||
    errors.length > 0
  ) {
    return failure<Opportunity>(errors);
  }
  if (!parseIsoInstant(lastVerifiedAt, 'lastVerifiedAt', errors)) {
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
    officialSubmissionUrl: validatedSubmissionUrl,
    lastVerifiedAt,
    verificationStatus,
    submissionRequirementsSummary,
    evidence,
  };
  return success(opportunity);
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
    isRecord(input['provenance']) ? input['provenance'] : {},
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
  const seenIds = new Set<string>();
  for (let i = 0; i < rawOpportunities.length; i += 1) {
    const result = validateOpportunity(rawOpportunities[i]);
    if (result.ok) {
      if (seenIds.has(result.value.id))
        fail(`opportunities[${i}].id`, `Duplicate opportunity id: ${result.value.id}.`, errors);
      else {
        seenIds.add(result.value.id);
        opportunities.push(result.value);
      }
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
  const seenIds = new Set<string>();
  for (let i = 0; i < input.length; i += 1) {
    const result = validateOpportunity(input[i]);
    if (result.ok) {
      if (seenIds.has(result.value.id))
        fail(`[${i}].id`, `Duplicate opportunity id: ${result.value.id}.`, errors);
      else {
        seenIds.add(result.value.id);
        out.push(result.value);
      }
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

/* ------------------------------------------------------------------ *
 * Strict field-level validators (reused by reverification & CLI)     *
 * ------------------------------------------------------------------ */

const STRICT_HOSTNAME_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/**
 * Validate a strict official HTTPS URL carrying a valid multi-label domain
 * hostname (rejects `https://`, `https:///path`, missing hostnames, bare
 * non-domain labels, and embedded whitespace).
 */
export function isStrictHttpsUrl(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0 || /\s/.test(value)) {
    return false;
  }
  const parsed = parseHttpUrl(value);
  if (parsed === undefined || parsed.protocol !== 'https:') {
    return false;
  }
  const host = parsed.hostname;
  if (host.length === 0 || host.length > 253 || host.startsWith('.') || host.endsWith('.')) {
    return false;
  }
  const labels = host.split('.');
  if (labels.length < 2) {
    return false;
  }
  return labels.every((label) => STRICT_HOSTNAME_LABEL.test(label));
}

export type OpportunityClaimFieldName =
  | 'status'
  | 'deadline'
  | 'wordCount'
  | 'fee'
  | 'simultaneousSubmissions'
  | 'previouslyPublished'
  | 'aiPolicy'
  | 'rights'
  | 'genres'
  | 'languages';

function rejectUnexpectedKeys(
  record: Record<string, unknown>,
  allowedKeys: readonly string[],
  basePath: string,
  sink: ErrorSink,
): boolean {
  const allowed = new Set(allowedKeys);
  let ok = true;
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      fail(
        `${basePath}.${key}`,
        `Unexpected property ${JSON.stringify(key)} is not allowed.`,
        sink,
      );
      ok = false;
    }
  }
  return ok;
}

/**
 * Strictly validate a single opportunity claim field value against the
 * canonical WaveHunter domain types and parsers (fail-closed on unknown
 * keys, wrong types, invalid enums, invalid ISO instants, invalid IANA
 * timezones, invalid URLs, or degraded rights strings).
 */
export function validateOpportunityFieldValue(
  field: OpportunityClaimFieldName,
  value: unknown,
  options: { readonly requireStructuredRights?: boolean } = {},
): ValidationResult<unknown> {
  const errors: ErrorSink = [];
  const requireStructuredRights = options.requireStructuredRights ?? true;

  switch (field) {
    case 'status': {
      const parsed = readEnum({ status: value }, 'status', OPPORTUNITY_STATUSES, errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'simultaneousSubmissions': {
      const parsed = readEnum(
        { simultaneousSubmissions: value },
        'simultaneousSubmissions',
        SIMULTANEOUS_SUBMISSION_POLICIES,
        errors,
      );
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'deadline': {
      if (!isRecord(value)) {
        return failure([
          {
            path: 'deadline',
            message: `Expected a deadline object but received ${describe(value)}.`,
          },
        ]);
      }
      const allowed = value['kind'] === 'unknown' ? ['kind'] : ['kind', 'at', 'timezone'];
      rejectUnexpectedKeys(value, allowed, 'deadline', errors);
      const parsed = parseDeadline(value, errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'wordCount': {
      if (!isRecord(value)) {
        return failure([
          {
            path: 'wordCount',
            message: `Expected a wordCount object but received ${describe(value)}.`,
          },
        ]);
      }
      const allowed = value['kind'] === 'unknown' ? ['kind'] : ['kind', 'min', 'max'];
      rejectUnexpectedKeys(value, allowed, 'wordCount', errors);
      if (value['kind'] === 'known') {
        if (!('min' in value)) {
          fail(
            'wordCount.min',
            'Known wordCount must explicitly include "min" (number or null).',
            errors,
          );
        }
        if (!('max' in value)) {
          fail(
            'wordCount.max',
            'Known wordCount must explicitly include "max" (number or null).',
            errors,
          );
        }
      }
      const parsed = parseWordCount(value, errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'fee': {
      if (!isRecord(value)) {
        return failure([
          { path: 'fee', message: `Expected a fee object but received ${describe(value)}.` },
        ]);
      }
      const allowed = value['kind'] === 'unknown' ? ['kind'] : ['kind', 'amount', 'currency'];
      rejectUnexpectedKeys(value, allowed, 'fee', errors);
      if (
        value['kind'] === 'known' &&
        (typeof value['currency'] !== 'string' || !/^[A-Z]{3}$/.test(value['currency']))
      ) {
        fail(
          'fee.currency',
          'Expected a 3-letter uppercase ISO-4217 currency code (e.g. "USD").',
          errors,
        );
      }
      const parsed = parseFee(value, errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'previouslyPublished': {
      if (!isRecord(value)) {
        return failure([
          {
            path: 'previouslyPublished',
            message: `Expected a previouslyPublished object but received ${describe(value)}.`,
          },
        ]);
      }
      const allowed = value['kind'] === 'unknown' ? ['kind'] : ['kind', 'value'];
      rejectUnexpectedKeys(value, allowed, 'previouslyPublished', errors);
      const parsed = parseTriState(value, errors, 'previouslyPublished');
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'aiPolicy': {
      if (!isRecord(value)) {
        return failure([
          {
            path: 'aiPolicy',
            message: `Expected an aiPolicy object but received ${describe(value)}.`,
          },
        ]);
      }
      rejectUnexpectedKeys(value, ['status', 'summary', 'sourceUrl'], 'aiPolicy', errors);
      if (
        value['summary'] !== undefined &&
        (typeof value['summary'] !== 'string' || value['summary'].trim().length === 0)
      ) {
        fail('aiPolicy.summary', 'Expected a non-empty summary string when provided.', errors);
      }
      if (
        value['sourceUrl'] !== undefined &&
        (typeof value['sourceUrl'] !== 'string' || !isStrictHttpsUrl(value['sourceUrl']))
      ) {
        fail(
          'aiPolicy.sourceUrl',
          'Expected a valid HTTPS URL with a valid domain hostname.',
          errors,
        );
      }
      const parsed = parseAiPolicy(value, errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      return success(parsed);
    }
    case 'genres': {
      const parsed = readGenreArray({ genres: value }, 'genres', errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      if (parsed.length === 0) {
        return failure([{ path: 'genres', message: 'Expected a non-empty array of genres.' }]);
      }
      return success(parsed);
    }
    case 'languages': {
      const parsed = readStringArray({ languages: value }, 'languages', errors);
      if (parsed === undefined || errors.length > 0) return failure(errors);
      if (parsed.length === 0) {
        return failure([
          { path: 'languages', message: 'Expected a non-empty array of languages.' },
        ]);
      }
      return success(parsed);
    }
    case 'rights': {
      if (!requireStructuredRights && typeof value === 'string' && value.trim().length > 0) {
        return success(value);
      }
      if (!isRecord(value)) {
        return failure([
          {
            path: 'rights',
            message:
              'Rights value must be a structured { summary, unavailableRights } object (cannot degrade to a plain string).',
          },
        ]);
      }
      rejectUnexpectedKeys(value, ['summary', 'unavailableRights'], 'rights', errors);
      const summary = readNonEmptyString(value, 'summary', errors);
      const unavailableRights = readStringArray(value, 'unavailableRights', errors);
      if (unavailableRights !== undefined && unavailableRights.length === 0) {
        fail(
          'rights.unavailableRights',
          'Structured rights must include at least one unavailableRights entry.',
          errors,
        );
      }
      if (summary === undefined || unavailableRights === undefined || errors.length > 0) {
        return failure(errors);
      }
      return success({ summary, unavailableRights });
    }
  }
}
