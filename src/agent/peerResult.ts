import { evaluateEligibility, type EligibilityResult } from '../eligibility/engine';
import { validateOpportunity } from '../domain/validation';
import type { Opportunity } from '../domain/opportunity';
import type { ValidationError, ValidationResult } from '../domain/validation';
import { failure, isRecord, success } from '../domain/validation';

export interface PeerGuidelinesPayload {
  readonly schemaVersion: 1;
  readonly synthetic: true;
  readonly publication: { readonly name: string; readonly fictional: true };
  readonly opportunity: Opportunity;
  readonly evidence: readonly unknown[];
}

/** Structural demo profile: no manuscript text or excerpts are accepted. */
export const SYNTHETIC_AUTHOR_PROFILE = {
  genre: 'fiction',
  language: 'en',
  wordCount: 2000,
  published: false,
  simultaneousSubmissionsAllowed: null,
  maximumFee: { amount: 5, currency: 'USD' },
  aiUse: 'none',
  rightsConstraints: [],
} as const;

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

/** Run the existing deterministic engine on validated peer-returned data. */
export function evaluatePeerGuidelines(
  payload: PeerGuidelinesPayload,
  asOf: string,
): EligibilityResult {
  return evaluateEligibility({
    opportunity: payload.opportunity,
    author: SYNTHETIC_AUTHOR_PROFILE,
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
