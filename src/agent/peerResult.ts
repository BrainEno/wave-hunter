import { evaluateEligibility, type EligibilityResult } from '../eligibility/engine';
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

/** Structured output returned by the internal `publisher_evidence_normalizer` agent. */
export interface NormalizedPublisherEvidence {
  readonly publisherName: string;
  readonly peerOrigin: string | null;
  readonly provenancePreserved: true;
  readonly normalizedEvidence: readonly {
    readonly field: string;
    readonly value: unknown;
    readonly sourceUrl: string;
    readonly excerpt: string;
    readonly verifiedAt: string;
    readonly sourceType: string;
    readonly verificationStatus: string;
  }[];
  readonly unknownFields: readonly string[];
  readonly conflicts: readonly {
    readonly field: string;
    readonly reason: string;
    readonly values: readonly unknown[];
  }[];
}

function onlyKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(record).every((key) => keys.includes(key));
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
  const normalizedEvidence: NormalizedPublisherEvidence['normalizedEvidence'][number][] = [];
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
  const conflicts: NormalizedPublisherEvidence['conflicts'][number][] = [];
  if (!Array.isArray(conflictsRaw)) {
    errors.push({ path: 'conflicts', message: 'Expected an array of conflict records.' });
  } else {
    conflictsRaw.forEach((entry, index) => {
      if (
        !isRecord(entry) ||
        typeof entry['field'] !== 'string' ||
        typeof entry['reason'] !== 'string' ||
        !Array.isArray(entry['values'])
      ) {
        errors.push({
          path: `conflicts[${index}]`,
          message: 'Conflict item must include field, reason, and values array.',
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
