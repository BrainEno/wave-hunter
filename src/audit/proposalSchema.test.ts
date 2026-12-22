/**
 * Real JSON Schema (Draft 2020-12) contract tests using Ajv2020.
 *
 * Validates `CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA` directly against the official
 * Draft 2020-12 meta-schema and against real generated/exported proposals as
 * well as malformed, forged, or inconsistent payloads — without relaxing
 * `additionalProperties: false`.
 */

import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { buildRealCheckableEntries, loadRealCatalog } from '../data/realCatalog';
import {
  buildCatalogUpdateProposal,
  CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA,
  inspectOpportunityFieldStates,
  serializeUpdateProposalJson,
} from './reverification';

const AS_OF = '2026-12-22T12:00:00Z';

function loadReal() {
  const res = loadRealCatalog();
  if (!res.ok) throw new Error('Expected real catalog to validate');
  return {
    catalog: res.value,
    entries: buildRealCheckableEntries(res.value.opportunities),
  };
}

describe('CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA (Ajv Draft 2020-12)', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA);

  it('compiles cleanly against Draft 2020-12 strict mode and validates real replace, add, revoke, and disputed->verified proposals', () => {
    const { catalog, entries } = loadReal();

    // 1. replace on existing verified field (real-one-story fee)
    const replaceRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'There is no fee to submit to One Story.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Confirmed zero reading fee.',
          confirmedByUser: true,
        },
      ],
    });
    expect(replaceRes.ok).toBe(true);
    if (!replaceRes.ok) return;
    expect(validate(replaceRes.value)).toBe(true);

    // Exported JSON round-trip validates against Schema directly
    const exportedJson = JSON.parse(serializeUpdateProposalJson(replaceRes.value)) as unknown;
    expect(validate(exportedJson)).toBe(true);

    // 2. add on a missing field (real-uncanny-magazine fee is missing evidence)
    const uncanny = entries.find((e) => e.opportunity.id === 'real-uncanny-magazine')!;
    const uncannyFee = inspectOpportunityFieldStates(uncanny, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    )!;
    expect(uncannyFee.verificationStatus).toBe('missing');

    const addRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-uncanny-magazine',
          claimField: 'fee',
          action: 'add',
          sourceUrl: 'https://www.uncannymagazine.com/submissions/',
          excerpt: 'Uncanny Magazine charges no submission fee.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Added official fee evidence.',
          confirmedByUser: true,
          proposedValue: { kind: 'known', amount: 0, currency: 'USD' },
        },
      ],
    });
    expect(addRes.ok).toBe(true);
    if (!addRes.ok) return;
    expect(validate(addRes.value)).toBe(true);

    // 3. revoke on an existing verified field
    const revokeRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'revoke',
          sourceUrl: '',
          excerpt: '',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'stale',
          reason: 'Fee policy page is undergoing revision.',
          confirmedByUser: true,
        },
      ],
    });
    expect(revokeRes.ok).toBe(true);
    if (!revokeRes.ok) return;
    expect(validate(revokeRes.value)).toBe(true);

    // 4. disputed -> verified with conflictResolutionNote
    const disputedRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-electric-literature',
          claimField: 'wordCount',
          action: 'replace',
          sourceUrl: 'https://electricliterature.com/submit/',
          excerpt: 'Recommended Reading accepts stories between 2,000 and 10,000 words.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Confirmed unified word count across guidelines and Submittable.',
          conflictResolutionNote:
            'Official Submittable page was updated to match the 2,000-10,000 word FAQ limit.',
          confirmedByUser: true,
          proposedValue: { kind: 'known', min: 2000, max: 10000 },
        },
      ],
    });
    expect(disputedRes.ok).toBe(true);
    if (!disputedRes.ok) return;
    expect(validate(disputedRes.value)).toBe(true);
  });

  it('rejects missing previousEvidence, missing proposedEvidence, wrong nested types, and unknown/manuscript fields', () => {
    const { catalog, entries } = loadReal();
    const baseRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'There is no fee to submit to One Story.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Routine refresh.',
          confirmedByUser: true,
        },
      ],
    });
    expect(baseRes.ok).toBe(true);
    if (!baseRes.ok) return;
    const base = JSON.parse(serializeUpdateProposalJson(baseRes.value)) as Record<string, unknown>;
    const baseChange = (base['changes'] as Record<string, unknown>[])[0]!;

    // Missing previousEvidence
    const noPrev = structuredClone(baseChange);
    delete noPrev['previousEvidence'];
    expect(validate({ ...base, changes: [noPrev] })).toBe(false);

    // Missing proposedEvidence
    const noProp = structuredClone(baseChange);
    delete noProp['proposedEvidence'];
    expect(validate({ ...base, changes: [noProp] })).toBe(false);

    // Wrong nested types: non-HTTPS sourceUrl
    const httpProp = structuredClone(baseChange);
    (httpProp['proposedEvidence'] as Record<string, unknown>)['sourceUrl'] =
      'http://insecure.example.com';
    expect(validate({ ...base, changes: [httpProp] })).toBe(false);

    // Wrong nested types: non-string excerpt
    const badExcerpt = structuredClone(baseChange);
    (badExcerpt['proposedEvidence'] as Record<string, unknown>)['excerpt'] = 12345;
    expect(validate({ ...base, changes: [badExcerpt] })).toBe(false);

    // Wrong nested types: bad timestamp format
    const badTime = structuredClone(baseChange);
    badTime['verifiedAt'] = 'not-a-timestamp';
    expect(validate({ ...base, changes: [badTime] })).toBe(false);

    // Unknown field on root (including manuscriptText)
    expect(validate({ ...base, manuscriptText: 'secret draft' })).toBe(false);

    // Unknown field on change item
    expect(validate({ ...base, changes: [{ ...baseChange, extraField: true }] })).toBe(false);

    // Unknown field inside nested proposedEvidence snapshot
    const extraNested = structuredClone(baseChange);
    (extraNested['proposedEvidence'] as Record<string, unknown>)['manuscript'] = 'leak';
    expect(validate({ ...base, changes: [extraNested] })).toBe(false);
  });

  it('rejects invalid action/evidence combinations and auto-apply/privacy flag tampering', () => {
    const { catalog, entries } = loadReal();
    const baseRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'There is no fee to submit to One Story.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Routine refresh.',
          confirmedByUser: true,
        },
      ],
    });
    expect(baseRes.ok).toBe(true);
    if (!baseRes.ok) return;
    const base = JSON.parse(serializeUpdateProposalJson(baseRes.value)) as Record<string, unknown>;
    const baseChange = (base['changes'] as Record<string, unknown>[])[0]!;

    // appliedToStaticCatalog: true rejected
    expect(validate({ ...base, appliedToStaticCatalog: true })).toBe(false);

    // manuscriptTextIncluded: true rejected
    expect(validate({ ...base, manuscriptTextIncluded: true })).toBe(false);

    // revoke with non-null proposedEvidence rejected
    expect(
      validate({
        ...base,
        changes: [{ ...baseChange, action: 'revoke', proposedStatus: 'stale' }],
      }),
    ).toBe(false);

    // revoke with proposedStatus: 'verified' rejected
    expect(
      validate({
        ...base,
        changes: [
          { ...baseChange, action: 'revoke', proposedEvidence: null, proposedStatus: 'verified' },
        ],
      }),
    ).toBe(false);

    // add when previousStatus is not 'missing' rejected
    expect(
      validate({
        ...base,
        changes: [{ ...baseChange, action: 'add' }],
      }),
    ).toBe(false);

    // replace when proposedEvidence is null rejected
    expect(
      validate({
        ...base,
        changes: [{ ...baseChange, action: 'replace', proposedEvidence: null }],
      }),
    ).toBe(false);

    // secondary_reference attempting to restore verified rejected
    const secondaryVerified = structuredClone(baseChange);
    (secondaryVerified['proposedEvidence'] as Record<string, unknown>)['sourceType'] =
      'secondary_reference';
    expect(validate({ ...base, changes: [secondaryVerified] })).toBe(false);

    // disputed -> verified without conflictResolutionNote rejected
    const disputedNoNote = structuredClone(baseChange);
    disputedNoNote['previousStatus'] = 'disputed';
    (disputedNoNote['previousEvidence'] as Record<string, unknown>)['verificationStatus'] =
      'disputed';
    expect(validate({ ...base, changes: [disputedNoNote] })).toBe(false);
  });

  it('rejects field-level type mismatches, impossible ISO dates, hostless HTTPS URLs, and nested manuscript keys', () => {
    const { catalog, entries } = loadReal();
    const baseRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'There is no fee to submit to One Story.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Routine refresh.',
          confirmedByUser: true,
        },
      ],
    });
    expect(baseRes.ok).toBe(true);
    if (!baseRes.ok) return;
    const base = JSON.parse(serializeUpdateProposalJson(baseRes.value)) as Record<string, unknown>;
    const baseChange = (base['changes'] as Record<string, unknown>[])[0]!;

    const withProposedValue = (
      claimField: string,
      prevValue: unknown,
      propValue: unknown,
    ): Record<string, unknown> => {
      const ch = structuredClone(baseChange);
      ch['claimField'] = claimField;
      (ch['previousEvidence'] as Record<string, unknown>)['value'] = prevValue;
      (ch['proposedEvidence'] as Record<string, unknown>)['value'] = propValue;
      return { ...base, changes: [ch] };
    };

    // fee as string instead of SubmissionFee object
    expect(
      withProposedValue('fee', { kind: 'known', amount: 0, currency: 'USD' }, '$3 USD'),
    ).toBeTruthy();
    expect(
      validate(withProposedValue('fee', { kind: 'known', amount: 0, currency: 'USD' }, '$3 USD')),
    ).toBe(false);

    // wordCount wrong structure (missing max, or string)
    expect(
      validate(
        withProposedValue(
          'wordCount',
          { kind: 'known', min: 3000, max: 8000 },
          { kind: 'known', min: 1000 },
        ),
      ),
    ).toBe(false);
    expect(
      validate(
        withProposedValue('wordCount', { kind: 'known', min: 3000, max: 8000 }, '5000 words'),
      ),
    ).toBe(false);

    // deadline invalid date (Feb 30) or wrong type
    expect(
      validate(
        withProposedValue(
          'deadline',
          { kind: 'unknown' },
          {
            kind: 'known',
            at: '2026-02-30T23:59:00Z',
            timezone: 'America/New_York',
          },
        ),
      ),
    ).toBe(false);
    expect(validate(withProposedValue('deadline', { kind: 'unknown' }, '2026-12-31'))).toBe(false);

    // status unknown enum value
    expect(validate(withProposedValue('status', 'open', 'accepting'))).toBe(false);

    // genres and languages non-array
    expect(validate(withProposedValue('genres', ['fiction'], 'fiction'))).toBe(false);
    expect(validate(withProposedValue('languages', ['en'], 'en'))).toBe(false);

    // aiPolicy wrong structure (string, or concrete policy missing sourceUrl)
    expect(validate(withProposedValue('aiPolicy', { status: 'unknown' }, 'disallowed'))).toBe(
      false,
    );
    expect(
      validate(withProposedValue('aiPolicy', { status: 'unknown' }, { status: 'disallowed' })),
    ).toBe(false);

    // previouslyPublished wrong structure (raw boolean instead of TriState)
    expect(
      validate(withProposedValue('previouslyPublished', { kind: 'known', value: false }, false)),
    ).toBe(false);

    // rights missing unavailableRights or degraded to plain string
    expect(
      validate(
        withProposedValue(
          'rights',
          { summary: 'First serial rights.', unavailableRights: ['first-serial'] },
          { summary: 'First serial rights.' },
        ),
      ),
    ).toBe(false);
    expect(
      validate(
        withProposedValue(
          'rights',
          { summary: 'First serial rights.', unavailableRights: ['first-serial'] },
          'First serial rights only',
        ),
      ),
    ).toBe(false);

    // Impossible ISO 8601 date in verifiedAt / createdAt
    const badDateChange = structuredClone(baseChange);
    badDateChange['verifiedAt'] = '2026-02-30T12:00:00Z';
    (badDateChange['proposedEvidence'] as Record<string, unknown>)['verifiedAt'] =
      '2026-02-30T12:00:00Z';
    expect(validate({ ...base, changes: [badDateChange] })).toBe(false);

    // HTTPS URL missing valid hostname
    for (const badUrl of ['https://', 'https:///submissions', 'https://invalid', 'https://.com']) {
      const badUrlChange = structuredClone(baseChange);
      (badUrlChange['proposedEvidence'] as Record<string, unknown>)['sourceUrl'] = badUrl;
      expect(validate({ ...base, changes: [badUrlChange] })).toBe(false);
    }

    // Forbidden manuscript key nested inside proposedEvidence.value
    expect(
      validate(
        withProposedValue(
          'fee',
          { kind: 'known', amount: 0, currency: 'USD' },
          { kind: 'known', amount: 0, currency: 'USD', manuscript: 'leaked story text' },
        ),
      ),
    ).toBe(false);
  });
});
