import {
  evaluateEligibility,
  type EligibilityEvidence,
  type EligibilityResult,
} from '../eligibility/engine';
import type { SchedulerEvidence, ScheduleEvidenceField } from '../scheduler/scheduler';
import { validateOpportunity } from '../domain/validation';
import type { Genre, Opportunity } from '../domain/opportunity';
import type { ValidationError, ValidationResult } from '../domain/validation';
import { failure, isRecord, success } from '../domain/validation';

export interface PeerGuidelinesPayload {
  readonly schemaVersion: 1;
  readonly synthetic: true;
  readonly publication: { readonly name: string; readonly fictional: true };
  readonly opportunity: Opportunity;
  readonly evidence: readonly unknown[];
}

export interface PeerAuthorProfile {
  readonly genre: Genre;
  readonly language: string;
  readonly wordCount: number | null;
  readonly published: boolean | null;
  readonly simultaneousSubmissionsAllowed: boolean | null;
  readonly maximumFee: { readonly amount: number; readonly currency: string } | null;
  readonly aiUse: 'none' | 'used' | 'unknown';
  readonly rightsConstraints: readonly string[];
}

/** Structural demo profile: no manuscript text or excerpts are accepted. */
export const SYNTHETIC_AUTHOR_PROFILE: PeerAuthorProfile = {
  genre: 'fiction',
  language: 'en',
  wordCount: 2000,
  published: false,
  simultaneousSubmissionsAllowed: null,
  maximumFee: { amount: 5, currency: 'USD' },
  aiUse: 'none',
  rightsConstraints: [],
};

/** Default writer profile for the speculative-fiction short story workflow. */
export const SPECULATIVE_SHORT_STORY_PROFILE: PeerAuthorProfile = {
  genre: 'speculative',
  language: 'en',
  wordCount: 3200,
  published: false,
  simultaneousSubmissionsAllowed: true,
  maximumFee: { amount: 10, currency: 'USD' },
  aiUse: 'none',
  rightsConstraints: [],
};

/** Structured evidence entry returned by the internal `publisher_evidence_normalizer` agent. */
export interface NormalizedEvidenceEntry {
  readonly field: string;
  readonly value: unknown;
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly verifiedAt: string;
  readonly sourceType: string;
  readonly verificationStatus: string;
}

/** Structured conflict record returned by the internal `publisher_evidence_normalizer` agent. */
export interface NormalizedEvidenceConflict {
  readonly field: string;
  readonly reason: string;
  readonly values: readonly unknown[];
}

/** Structured output returned by the internal `publisher_evidence_normalizer` agent. */
export interface NormalizedPublisherEvidence {
  readonly publisherName: string;
  readonly peerOrigin: string | null;
  readonly provenancePreserved: true;
  readonly normalizedEvidence: readonly NormalizedEvidenceEntry[];
  readonly unknownFields: readonly string[];
  readonly conflicts: readonly NormalizedEvidenceConflict[];
}

const SCHEDULER_FIELDS: ReadonlySet<string> = new Set<ScheduleEvidenceField>([
  'status',
  'deadline',
  'fee',
  'simultaneousSubmissions',
  'responseTimeDays',
]);

const VALID_SOURCE_TYPES: ReadonlySet<string> = new Set([
  'official_guidelines',
  'official_faq',
  'official_submission_page',
  'secondary_reference',
]);

const VALID_VERIFICATION_STATUSES: ReadonlySet<string> = new Set([
  'verified',
  'needs_review',
  'stale',
  'disputed',
]);

function onlyKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(record).every((key) => keys.includes(key));
}

/**
 * Deterministic canonical JSON serialization with sorted object keys so deep
 * value comparisons are independent of property insertion order.
 */
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalStringify(record[key])}`)
    .join(',')}}`;
}

function evidenceSignature(entry: NormalizedEvidenceEntry): string {
  return canonicalStringify({
    field: entry.field,
    value: entry.value,
    sourceUrl: entry.sourceUrl,
    excerpt: entry.excerpt,
    verifiedAt: entry.verifiedAt,
    sourceType: entry.sourceType,
    verificationStatus: entry.verificationStatus,
  });
}

function parseArtifactEvidenceEntries(
  rawEvidence: readonly unknown[],
): ValidationResult<readonly NormalizedEvidenceEntry[]> {
  const errors: ValidationError[] = [];
  const entries: NormalizedEvidenceEntry[] = [];
  rawEvidence.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push({ path: `evidence[${index}]`, message: 'Expected an evidence object.' });
      return;
    }
    const field = item['field'];
    const sourceUrl = item['sourceUrl'];
    const excerpt = item['excerpt'];
    const verifiedAt = item['verifiedAt'];
    const sourceType = item['sourceType'];
    const verificationStatus = item['verificationStatus'];
    if (
      typeof field !== 'string' ||
      typeof sourceUrl !== 'string' ||
      typeof excerpt !== 'string' ||
      typeof verifiedAt !== 'string' ||
      typeof sourceType !== 'string' ||
      typeof verificationStatus !== 'string'
    ) {
      errors.push({
        path: `evidence[${index}]`,
        message: 'Peer artifact evidence entry is missing required provenance fields.',
      });
      return;
    }
    entries.push({
      field,
      value: item['value'],
      sourceUrl,
      excerpt,
      verifiedAt,
      sourceType,
      verificationStatus,
    });
  });
  return errors.length > 0 ? failure(errors) : success(entries);
}

/** Compute the exact set of unknown fields declared on a validated Opportunity. */
export function computeExpectedUnknownFields(opportunity: Opportunity): readonly string[] {
  const unknown: string[] = [];
  if (opportunity.status === 'unknown') unknown.push('status');
  if (opportunity.deadline.kind === 'unknown') unknown.push('deadline');
  if (opportunity.wordCount.kind === 'unknown') unknown.push('wordCount');
  if (opportunity.fee.kind === 'unknown') unknown.push('fee');
  if (opportunity.simultaneousSubmissions === 'unknown') unknown.push('simultaneousSubmissions');
  if (opportunity.previouslyPublished.kind === 'unknown') unknown.push('previouslyPublished');
  if (opportunity.aiPolicy.status === 'unknown') unknown.push('aiPolicy');
  return unknown.sort();
}

/**
 * Detect genuine conflicting assertions in canonical evidence (multiple entries
 * for the same field with distinct canonical values).
 */
export function computeExpectedEvidenceConflicts(
  entries: readonly NormalizedEvidenceEntry[],
): ReadonlyMap<string, readonly string[]> {
  const byField = new Map<string, Map<string, unknown>>();
  for (const entry of entries) {
    let seen = byField.get(entry.field);
    if (seen === undefined) {
      seen = new Map<string, unknown>();
      byField.set(entry.field, seen);
    }
    seen.set(canonicalStringify(entry.value), entry.value);
  }
  const conflicts = new Map<string, readonly string[]>();
  for (const [field, values] of byField.entries()) {
    if (values.size > 1) {
      conflicts.set(field, [...values.keys()].sort());
    }
  }
  return conflicts;
}

/** Validate the peer's public synthetic artifact before deterministic evaluation. */
export function validatePeerGuidelinesArtifact(
  response: unknown,
): ValidationResult<PeerGuidelinesPayload> {
  const errors: ValidationError[] = [];
  if (!isRecord(response))
    return failure([{ path: 'response', message: 'Expected a JSON object from the peer agent.' }]);
  if (!onlyKeys(response, ['schemaVersion', 'synthetic', 'publication', 'opportunity', 'evidence']))
    errors.push({ path: 'response', message: 'Peer response contains unsupported fields.' });
  if (response['schemaVersion'] !== 1)
    errors.push({ path: 'schemaVersion', message: 'Expected peer guideline schema version 1.' });
  if (response['synthetic'] !== true)
    errors.push({
      path: 'synthetic',
      message: 'The peer fixture must be explicitly marked synthetic.',
    });
  const publication = response['publication'];
  if (!isRecord(publication)) {
    errors.push({ path: 'publication', message: 'Expected publication metadata.' });
  } else {
    if (!onlyKeys(publication, ['name', 'fictional']))
      errors.push({
        path: 'publication',
        message: 'Publication metadata contains unsupported fields.',
      });
    if (typeof publication['name'] !== 'string' || publication['name'].trim() === '')
      errors.push({ path: 'publication.name', message: 'Expected a non-empty publication name.' });
    if (publication['fictional'] !== true)
      errors.push({
        path: 'publication.fictional',
        message: 'The fixture publication must be explicitly fictional.',
      });
  }
  const opportunityResult = validateOpportunity(response['opportunity']);
  if (!opportunityResult.ok)
    opportunityResult.errors.forEach((error) =>
      errors.push({ path: `opportunity.${error.path}`, message: error.message }),
    );
  if (!Array.isArray(response['evidence']))
    errors.push({ path: 'evidence', message: 'Expected a structured evidence array.' });
  if (errors.length > 0 || !opportunityResult.ok || !Array.isArray(response['evidence']))
    return failure(errors);

  if (!isRecord(publication) || typeof publication['name'] !== 'string')
    return failure([
      { path: 'publication.name', message: 'Expected a non-empty publication name.' },
    ]);
  const candidate: PeerGuidelinesPayload = {
    schemaVersion: 1,
    synthetic: true,
    publication: { name: publication['name'], fictional: true },
    opportunity: opportunityResult.value,
    evidence: response['evidence'],
  };
  return success(candidate);
}

/**
 * Validate structured output returned by the internal
 * `publisher_evidence_normalizer` helper agent. Rejects invented or malformed
 * shapes and requires provenance preservation to be explicitly attested.
 */
export function validateNormalizedEvidenceOutput(
  raw: unknown,
): ValidationResult<NormalizedPublisherEvidence> {
  const errors: ValidationError[] = [];
  if (!isRecord(raw)) {
    return failure([
      { path: 'normalized', message: 'Expected a JSON object from the helper agent.' },
    ]);
  }
  if (
    !onlyKeys(raw, [
      'publisherName',
      'peerOrigin',
      'provenancePreserved',
      'normalizedEvidence',
      'unknownFields',
      'conflicts',
    ])
  ) {
    errors.push({ path: 'normalized', message: 'Helper output contains unsupported fields.' });
  }
  const publisherName = raw['publisherName'];
  if (typeof publisherName !== 'string' || publisherName.trim() === '') {
    errors.push({ path: 'publisherName', message: 'Expected a non-empty publisherName.' });
  }
  const peerOriginRaw = raw['peerOrigin'];
  if (peerOriginRaw !== undefined && peerOriginRaw !== null && typeof peerOriginRaw !== 'string') {
    errors.push({ path: 'peerOrigin', message: 'Expected a string or null peerOrigin.' });
  }
  if (raw['provenancePreserved'] !== true) {
    errors.push({
      path: 'provenancePreserved',
      message: 'Helper agent must confirm provenancePreserved === true.',
    });
  }
  const evidenceRaw = raw['normalizedEvidence'];
  const normalizedEvidence: NormalizedEvidenceEntry[] = [];
  if (!Array.isArray(evidenceRaw)) {
    errors.push({ path: 'normalizedEvidence', message: 'Expected an array of evidence records.' });
  } else {
    evidenceRaw.forEach((entry, index) => {
      if (!isRecord(entry)) {
        errors.push({
          path: `normalizedEvidence[${index}]`,
          message: 'Expected an evidence object.',
        });
        return;
      }
      if (
        !onlyKeys(entry, [
          'field',
          'value',
          'sourceUrl',
          'excerpt',
          'verifiedAt',
          'sourceType',
          'verificationStatus',
        ])
      ) {
        errors.push({
          path: `normalizedEvidence[${index}]`,
          message: 'Evidence item contains unsupported fields.',
        });
        return;
      }
      const field = entry['field'];
      const sourceUrl = entry['sourceUrl'];
      const excerpt = entry['excerpt'];
      const verifiedAt = entry['verifiedAt'];
      const sourceType = entry['sourceType'];
      const verificationStatus = entry['verificationStatus'];
      if (
        typeof field !== 'string' ||
        typeof sourceUrl !== 'string' ||
        typeof excerpt !== 'string' ||
        typeof verifiedAt !== 'string' ||
        typeof sourceType !== 'string' ||
        typeof verificationStatus !== 'string'
      ) {
        errors.push({
          path: `normalizedEvidence[${index}]`,
          message: 'Evidence item is missing required provenance fields.',
        });
        return;
      }
      normalizedEvidence.push({
        field,
        value: entry['value'],
        sourceUrl,
        excerpt,
        verifiedAt,
        sourceType,
        verificationStatus,
      });
    });
  }
  const unknownFieldsRaw = raw['unknownFields'];
  if (
    !Array.isArray(unknownFieldsRaw) ||
    !unknownFieldsRaw.every((item: unknown) => typeof item === 'string')
  ) {
    errors.push({ path: 'unknownFields', message: 'Expected an array of unknown field names.' });
  }
  const conflictsRaw = raw['conflicts'];
  const conflicts: NormalizedEvidenceConflict[] = [];
  if (!Array.isArray(conflictsRaw)) {
    errors.push({ path: 'conflicts', message: 'Expected an array of conflict records.' });
  } else {
    conflictsRaw.forEach((entry, index) => {
      if (
        !isRecord(entry) ||
        !onlyKeys(entry, ['field', 'reason', 'values']) ||
        typeof entry['field'] !== 'string' ||
        typeof entry['reason'] !== 'string' ||
        !Array.isArray(entry['values'])
      ) {
        errors.push({
          path: `conflicts[${index}]`,
          message: 'Conflict item must include only field, reason, and values array.',
        });
        return;
      }
      conflicts.push({
        field: entry['field'],
        reason: entry['reason'],
        values: entry['values'],
      });
    });
  }

  if (errors.length > 0 || typeof publisherName !== 'string' || !Array.isArray(unknownFieldsRaw)) {
    return failure(errors);
  }
  return success({
    publisherName,
    peerOrigin: typeof peerOriginRaw === 'string' ? peerOriginRaw : null,
    provenancePreserved: true,
    normalizedEvidence,
    unknownFields: unknownFieldsRaw as readonly string[],
    conflicts,
  });
}

/**
 * Lossless reconciliation boundary between the internal
 * `publisher_evidence_normalizer` helper output and the canonical peer
 * `guidelines.json` artifact.
 *
 * Guarantees:
 * - Every canonical evidence entry (field, value, sourceUrl, excerpt,
 *   verifiedAt, sourceType, verificationStatus) is preserved verbatim.
 * - No fabricated, modified, or extra evidence entries are accepted.
 * - All unknown fields on the canonical opportunity are preserved and no known
 *   field is fabricated as unknown.
 * - Real conflicting assertions are preserved and fabricated conflicts are
 *   rejected.
 */
export function verifyNormalizedEvidenceAgainstArtifact(
  normalized: NormalizedPublisherEvidence,
  artifact: PeerGuidelinesPayload,
): ValidationResult<NormalizedPublisherEvidence> {
  const errors: ValidationError[] = [];

  if (normalized.publisherName !== artifact.publication.name) {
    errors.push({
      path: 'publisherName',
      message: `Normalized publisherName "${normalized.publisherName}" does not match artifact "${artifact.publication.name}".`,
    });
  }

  const artifactEvidenceResult = parseArtifactEvidenceEntries(artifact.evidence);
  if (!artifactEvidenceResult.ok) {
    return artifactEvidenceResult;
  }
  const artifactEntries = artifactEvidenceResult.value;

  // Build multiset of canonical evidence signatures.
  const expectedCounts = new Map<string, number>();
  for (const entry of artifactEntries) {
    const sig = evidenceSignature(entry);
    expectedCounts.set(sig, (expectedCounts.get(sig) ?? 0) + 1);
  }

  const remainingCounts = new Map(expectedCounts);
  normalized.normalizedEvidence.forEach((entry, index) => {
    const sig = evidenceSignature(entry);
    const remaining = remainingCounts.get(sig) ?? 0;
    if (remaining <= 0) {
      errors.push({
        path: `normalizedEvidence[${index}]`,
        message: `Normalized evidence entry for field "${entry.field}" does not match any unconsumed canonical artifact entry (modified provenance/value or fabricated entry).`,
      });
      return;
    }
    remainingCounts.set(sig, remaining - 1);
  });

  for (const entry of artifactEntries) {
    const sig = evidenceSignature(entry);
    const leftover = remainingCounts.get(sig) ?? 0;
    if (leftover > 0) {
      errors.push({
        path: 'normalizedEvidence',
        message: `Normalized output is missing canonical evidence entry for field "${entry.field}" (${entry.sourceUrl}).`,
      });
      remainingCounts.set(sig, leftover - 1);
    }
  }

  // Verify unknown fields preservation (lossless, no omissions, no fabrications).
  const expectedUnknown = new Set(computeExpectedUnknownFields(artifact.opportunity));
  const actualUnknown = new Set(normalized.unknownFields);
  for (const field of expectedUnknown) {
    if (!actualUnknown.has(field)) {
      errors.push({
        path: 'unknownFields',
        message: `Normalized output omitted unknown field "${field}".`,
      });
    }
  }
  for (const field of actualUnknown) {
    if (!expectedUnknown.has(field)) {
      errors.push({
        path: 'unknownFields',
        message: `Normalized output fabricated unknown field "${field}" that is not unknown in the canonical artifact.`,
      });
    }
  }

  // Verify conflicts preservation (lossless, no omissions, no fabrications).
  const expectedConflicts = computeExpectedEvidenceConflicts(artifactEntries);
  const seenConflictFields = new Set<string>();
  normalized.conflicts.forEach((conflict, index) => {
    const expectedValues = expectedConflicts.get(conflict.field);
    if (expectedValues === undefined) {
      errors.push({
        path: `conflicts[${index}]`,
        message: `Normalized output fabricated a conflict for field "${conflict.field}" with no conflicting canonical assertions.`,
      });
      return;
    }
    if (seenConflictFields.has(conflict.field)) {
      errors.push({
        path: `conflicts[${index}]`,
        message: `Duplicate conflict entry for field "${conflict.field}".`,
      });
      return;
    }
    seenConflictFields.add(conflict.field);
    const actualValues = [...new Set(conflict.values.map((v) => canonicalStringify(v)))].sort();
    if (
      actualValues.length !== expectedValues.length ||
      actualValues.some((val, i) => val !== expectedValues[i])
    ) {
      errors.push({
        path: `conflicts[${index}].values`,
        message: `Conflict values for field "${conflict.field}" do not match canonical conflicting assertions.`,
      });
    }
  });
  for (const field of expectedConflicts.keys()) {
    if (!seenConflictFields.has(field)) {
      errors.push({
        path: 'conflicts',
        message: `Normalized output omitted genuine conflict for field "${field}".`,
      });
    }
  }

  return errors.length > 0 ? failure(errors) : success(normalized);
}

/**
 * Extract the raw JSON result emitted by `publisher_evidence_normalizer` from
 * the nsDeploy runtime trace for the current turn. Fails closed if the helper
 * did not run, failed, or produced invalid JSON.
 */
export function extractNormalizedEvidenceFromTrace(
  traceEvents: readonly Record<string, unknown>[],
): ValidationResult<NormalizedPublisherEvidence> {
  const helperEnd = traceEvents.find(
    (event) =>
      event['kind'] === 'agent' &&
      event['phase'] === 'end' &&
      event['agent'] === 'publisher_evidence_normalizer',
  );
  if (helperEnd === undefined) {
    return failure([
      {
        path: 'normalizer.trace',
        message:
          'Internal helper agent publisher_evidence_normalizer did not complete in this turn.',
      },
    ]);
  }
  if (helperEnd['status'] === 'error') {
    return failure([
      {
        path: 'normalizer.trace',
        message: 'Internal helper agent publisher_evidence_normalizer failed during execution.',
      },
    ]);
  }
  const helperResultEvents = traceEvents.filter(
    (event) =>
      event['kind'] === 'agent_result' &&
      event['agent'] === 'publisher_evidence_normalizer' &&
      typeof event['text'] === 'string',
  );
  const latestResult = helperResultEvents.at(-1);
  if (latestResult === undefined || typeof latestResult['text'] !== 'string') {
    return failure([
      {
        path: 'normalizer.result',
        message:
          'Internal helper agent publisher_evidence_normalizer did not emit a structured agent_result payload.',
      },
    ]);
  }
  const parsed = parsePeerAgentText(latestResult['text']);
  if (!parsed.ok) {
    return failure(
      parsed.errors.map((err) => ({
        path: `normalizer.${err.path}`,
        message: `Internal helper agent returned invalid JSON: ${err.message}`,
      })),
    );
  }
  return validateNormalizedEvidenceOutput(parsed.value);
}

/**
 * Convert a `PeerAuthorProfile` into the strict single-type JSON Schema input
 * accepted by the registered `check_eligibility` runtime action (omitting
 * `null` optional fields instead of passing explicit `null`).
 */
export function toCoreActionAuthorInput(
  profile: PeerAuthorProfile,
): Readonly<Record<string, unknown>> {
  const input: Record<string, unknown> = {
    genre: profile.genre,
    language: profile.language,
    aiUse: profile.aiUse,
    rightsConstraints: [...profile.rightsConstraints],
  };
  if (profile.wordCount !== null) input['wordCount'] = profile.wordCount;
  if (profile.published !== null) input['published'] = profile.published;
  if (profile.simultaneousSubmissionsAllowed !== null) {
    input['simultaneousSubmissionsAllowed'] = profile.simultaneousSubmissionsAllowed;
  }
  if (profile.maximumFee !== null) {
    input['maximumFee'] = {
      amount: profile.maximumFee.amount,
      currency: profile.maximumFee.currency,
    };
  }
  return input;
}

/**
 * Derive canonical `SchedulerEvidence[]` from a validated peer guidelines
 * artifact. Only includes scheduling-relevant fields actually present in the
 * artifact; never invents response times or missing policies.
 */
export function extractSchedulerEvidenceFromPeerArtifact(
  payload: PeerGuidelinesPayload,
): readonly SchedulerEvidence[] {
  const parsed = parseArtifactEvidenceEntries(payload.evidence);
  if (!parsed.ok) return [];
  const items: SchedulerEvidence[] = [];
  for (const entry of parsed.value) {
    if (
      !SCHEDULER_FIELDS.has(entry.field) ||
      !VALID_SOURCE_TYPES.has(entry.sourceType) ||
      !VALID_VERIFICATION_STATUSES.has(entry.verificationStatus)
    ) {
      continue;
    }
    items.push({
      opportunityId: payload.opportunity.id,
      field: entry.field as ScheduleEvidenceField,
      value: entry.value,
      sourceUrl: entry.sourceUrl,
      excerpt: entry.excerpt,
      verifiedAt: entry.verifiedAt,
      sourceType: entry.sourceType as SchedulerEvidence['sourceType'],
      status: entry.verificationStatus as SchedulerEvidence['status'],
    });
  }
  return items;
}

/** Extract validated EligibilityEvidence[] from a peer artifact. */
export function extractEligibilityEvidenceFromPeerArtifact(
  payload: PeerGuidelinesPayload,
): readonly EligibilityEvidence[] {
  return payload.evidence as readonly EligibilityEvidence[];
}

/** Run the existing deterministic engine on validated peer-returned data. */
export function evaluatePeerGuidelines(
  payload: PeerGuidelinesPayload,
  asOf: string,
  author: PeerAuthorProfile = SYNTHETIC_AUTHOR_PROFILE,
): EligibilityResult {
  return evaluateEligibility({
    opportunity: payload.opportunity,
    author,
    evidence: payload.evidence,
    asOf,
    maxEvidenceAgeDays: 365,
  });
}

export function parsePeerAgentText(text: string): ValidationResult<unknown> {
  try {
    return success(JSON.parse(text) as unknown);
  } catch {
    return failure([{ path: 'peer.text', message: 'Peer agent did not return valid JSON.' }]);
  }
}
