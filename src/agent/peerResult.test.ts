import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SPECULATIVE_SHORT_STORY_PROFILE,
  computeExpectedEvidenceConflicts,
  computeExpectedUnknownFields,
  evaluatePeerGuidelines,
  extractNormalizedEvidenceFromTrace,
  extractSchedulerEvidenceFromPeerArtifact,
  validateNormalizedEvidenceOutput,
  validatePeerGuidelinesArtifact,
  verifyNormalizedEvidenceAgainstArtifact,
  type NormalizedEvidenceEntry,
  type NormalizedPublisherEvidence,
  type PeerGuidelinesPayload,
} from './peerResult';

function readFixture(relativePath = '../../public/fictional-peer/guidelines.json'): unknown {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8')) as unknown;
}

function buildCanonicalNormalized(payload: PeerGuidelinesPayload): NormalizedPublisherEvidence {
  const normalizedEvidence: NormalizedEvidenceEntry[] = payload.evidence.map((item) => {
    const record = item as Record<string, unknown>;
    return {
      field: String(record['field']),
      value: record['value'],
      sourceUrl: String(record['sourceUrl']),
      excerpt: String(record['excerpt']),
      verifiedAt: String(record['verifiedAt']),
      sourceType: String(record['sourceType']),
      verificationStatus: String(record['verificationStatus']),
    };
  });
  const expectedConflictMap = computeExpectedEvidenceConflicts(normalizedEvidence);
  const conflicts = [...expectedConflictMap.entries()].map(([field, canonicalValues]) => ({
    field,
    reason: `Conflicting assertions observed for ${field}`,
    values: canonicalValues.map((raw) => JSON.parse(raw) as unknown),
  }));
  return {
    publisherName: payload.publication.name,
    peerOrigin: null,
    provenancePreserved: true,
    normalizedEvidence,
    unknownFields: computeExpectedUnknownFields(payload.opportunity),
    conflicts,
  };
}

describe('fictional peer artifact boundary', () => {
  it('accepts the synthetic fixture and computes a deterministic report', () => {
    const parsed = validatePeerGuidelinesArtifact(readFixture());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const evaluated = evaluatePeerGuidelines(parsed.value, '2026-12-20T12:00:00.000Z');
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.value.opportunityId).toBe('lantern-grove-fiction-demo');
      expect(evaluated.value.rules.some((rule) => rule.officialSourceUrl !== null)).toBe(true);
      expect(evaluated.value.rules.some((rule) => rule.verificationTime !== null)).toBe(true);
    }
  });

  it('evaluates Briarwood against the speculative short-story profile with explicit pass and fail rules', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const evaluated = evaluatePeerGuidelines(
      parsed.value,
      '2026-12-20T12:00:00.000Z',
      SPECULATIVE_SHORT_STORY_PROFILE,
    );
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.value.decision).toBe('ineligible');
    const byId = new Map(evaluated.value.rules.map((r) => [r.ruleId, r]));
    expect(byId.get('genre')?.status).toBe('pass');
    expect(byId.get('maximum-words')?.status).toBe('pass');
    expect(byId.get('fee-budget')?.status).toBe('fail');
    expect(byId.get('simultaneous-submissions')?.status).toBe('fail');
  });

  it('preserves conservative unknown rules for Copper Harbor guidelines', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/copper-harbor/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const evaluated = evaluatePeerGuidelines(parsed.value, '2026-12-20T12:00:00.000Z');
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.value.rules.some((r) => r.status === 'unknown')).toBe(true);
  });

  it('rejects malformed or non-fictional peer output before evaluation', () => {
    expect(validatePeerGuidelinesArtifact('{not-json').ok).toBe(false);
    const fixture = readFixture();
    if (typeof fixture !== 'object' || fixture === null || Array.isArray(fixture)) return;
    const altered = JSON.parse(JSON.stringify(fixture)) as Record<string, unknown>;
    altered['synthetic'] = false;
    expect(validatePeerGuidelinesArtifact(altered).ok).toBe(false);
  });

  it('rejects unrecognized top-level fields and malformed evidence collections', () => {
    const fixture = readFixture();
    if (typeof fixture !== 'object' || fixture === null || Array.isArray(fixture)) return;
    const withExtra = { ...fixture, manuscript: 'must never be accepted' };
    expect(validatePeerGuidelinesArtifact(withExtra).ok).toBe(false);

    const malformed = JSON.parse(JSON.stringify(fixture)) as Record<string, unknown>;
    malformed['evidence'] = 'not-an-array';
    expect(validatePeerGuidelinesArtifact(malformed).ok).toBe(false);
  });
});

describe('publisher_evidence_normalizer output validation', () => {
  it('accepts valid normalized evidence preserving provenance, unknowns, and conflicts', () => {
    const valid = {
      publisherName: 'Briarwood Speculative Quarterly',
      peerOrigin: 'http://localhost:4614',
      provenancePreserved: true,
      normalizedEvidence: [
        {
          field: 'fee',
          value: { amount: 15, currency: 'USD' },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'Reading fee is $15 USD.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
      ],
      unknownFields: ['rightsSummary'],
      conflicts: [],
    };
    const result = validateNormalizedEvidenceOutput(valid);
    expect(result.ok).toBe(true);
  });

  it('rejects non-object inputs or outputs that leak manuscript fields', () => {
    expect(validateNormalizedEvidenceOutput('not-an-object').ok).toBe(false);
    const withManuscript = {
      publisherName: 'Test',
      peerOrigin: null,
      provenancePreserved: true,
      normalizedEvidence: [],
      unknownFields: [],
      conflicts: [],
      manuscript: 'secret draft text',
    };
    expect(validateNormalizedEvidenceOutput(withManuscript).ok).toBe(false);
  });
});

describe('lossless helper normalization validation boundary', () => {
  it('succeeds when helper output losslessly preserves canonical Briarwood evidence', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const normalized = buildCanonicalNormalized(parsed.value);
    const trace = [
      { kind: 'agent', phase: 'start', agent: 'publisher_evidence_normalizer' },
      {
        kind: 'agent_result',
        agent: 'publisher_evidence_normalizer',
        text: JSON.stringify(normalized),
      },
      { kind: 'agent', phase: 'end', agent: 'publisher_evidence_normalizer' },
    ];
    const extracted = extractNormalizedEvidenceFromTrace(trace);
    expect(extracted.ok).toBe(true);
    if (!extracted.ok) return;
    const verified = verifyNormalizedEvidenceAgainstArtifact(extracted.value, parsed.value);
    expect(verified.ok).toBe(true);
  });

  it('rejects missing helper result in runtime trace', () => {
    const trace = [{ kind: 'agent', phase: 'end', agent: 'publisher_evidence_normalizer' }];
    const extracted = extractNormalizedEvidenceFromTrace(trace);
    expect(extracted.ok).toBe(false);
  });

  it('rejects helper execution failure in runtime trace', () => {
    const trace = [
      { kind: 'agent', phase: 'start', agent: 'publisher_evidence_normalizer' },
      {
        kind: 'agent',
        phase: 'end',
        agent: 'publisher_evidence_normalizer',
        error: 'Router stream terminated',
      },
    ];
    const extracted = extractNormalizedEvidenceFromTrace(trace);
    expect(extracted.ok).toBe(false);
  });

  it('rejects invalid JSON returned by helper agent', () => {
    const trace = [
      { kind: 'agent_result', agent: 'publisher_evidence_normalizer', text: '{not-valid-json' },
      { kind: 'agent', phase: 'end', agent: 'publisher_evidence_normalizer' },
    ];
    const extracted = extractNormalizedEvidenceFromTrace(trace);
    expect(extracted.ok).toBe(false);
  });

  it('rejects missing evidence entries', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const missingOne: NormalizedPublisherEvidence = {
      ...canonical,
      normalizedEvidence: canonical.normalizedEvidence.slice(1),
    };
    const verified = verifyNormalizedEvidenceAgainstArtifact(missingOne, parsed.value);
    expect(verified.ok).toBe(false);
  });

  it('rejects modified source URLs', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const modified: NormalizedPublisherEvidence = {
      ...canonical,
      normalizedEvidence: canonical.normalizedEvidence.map((entry, idx) =>
        idx === 0 ? { ...entry, sourceUrl: 'https://tampered.invalid/guidelines' } : entry,
      ),
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(modified, parsed.value).ok).toBe(false);
  });

  it('rejects modified excerpts', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const modified: NormalizedPublisherEvidence = {
      ...canonical,
      normalizedEvidence: canonical.normalizedEvidence.map((entry, idx) =>
        idx === 0 ? { ...entry, excerpt: 'Tampered excerpt text.' } : entry,
      ),
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(modified, parsed.value).ok).toBe(false);
  });

  it('rejects modified verification timestamps', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const modified: NormalizedPublisherEvidence = {
      ...canonical,
      normalizedEvidence: canonical.normalizedEvidence.map((entry, idx) =>
        idx === 0 ? { ...entry, verifiedAt: '2099-01-01T00:00:00.000Z' } : entry,
      ),
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(modified, parsed.value).ok).toBe(false);
  });

  it('rejects invented evidence values', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const invented: NormalizedPublisherEvidence = {
      ...canonical,
      normalizedEvidence: [
        ...canonical.normalizedEvidence,
        {
          field: 'responseTimeDays',
          value: { minDays: 14, maxDays: 30 },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'Invented response window.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
      ],
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(invented, parsed.value).ok).toBe(false);
  });

  it('rejects missing unknown fields on Copper Harbor guidelines', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/copper-harbor/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    expect(canonical.unknownFields.length).toBeGreaterThan(0);
    const droppedUnknowns: NormalizedPublisherEvidence = {
      ...canonical,
      unknownFields: [],
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(droppedUnknowns, parsed.value).ok).toBe(false);
  });

  it('rejects fabricated conflicts when canonical evidence has no conflict', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const canonical = buildCanonicalNormalized(parsed.value);
    const fabricatedConflict: NormalizedPublisherEvidence = {
      ...canonical,
      conflicts: [
        {
          field: 'fee',
          reason: 'Fabricated disagreement',
          values: [
            { amount: 0, currency: 'USD' },
            { amount: 15, currency: 'USD' },
          ],
        },
      ],
    };
    expect(verifyNormalizedEvidenceAgainstArtifact(fabricatedConflict, parsed.value).ok).toBe(
      false,
    );
  });
});

describe('explicit asOf determinism and scheduler evidence extraction', () => {
  it('produces identical reports for identical inputs and identical asOf', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const first = evaluatePeerGuidelines(
      parsed.value,
      '2026-12-20T00:00:00.000Z',
      SPECULATIVE_SHORT_STORY_PROFILE,
    );
    const second = evaluatePeerGuidelines(
      parsed.value,
      '2026-12-20T00:00:00.000Z',
      SPECULATIVE_SHORT_STORY_PROFILE,
    );
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('changes only time-dependent rules when asOf crosses a deadline', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/briarwood/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const beforeDeadline = evaluatePeerGuidelines(
      parsed.value,
      '2026-12-20T00:00:00.000Z',
      SPECULATIVE_SHORT_STORY_PROFILE,
    );
    const afterDeadline = evaluatePeerGuidelines(
      parsed.value,
      '2027-07-01T00:00:00.000Z',
      SPECULATIVE_SHORT_STORY_PROFILE,
    );
    expect(beforeDeadline.ok).toBe(true);
    expect(afterDeadline.ok).toBe(true);
    if (!beforeDeadline.ok || !afterDeadline.ok) return;
    const beforeMap = new Map(beforeDeadline.value.rules.map((r) => [r.ruleId, r.status]));
    const afterMap = new Map(afterDeadline.value.rules.map((r) => [r.ruleId, r.status]));
    expect(beforeMap.get('submission-window')).toBe('pass');
    expect(afterMap.get('submission-window')).toBe('fail');
    // Time-independent rules remain identical.
    expect(afterMap.get('genre')).toBe(beforeMap.get('genre'));
    expect(afterMap.get('maximum-words')).toBe(beforeMap.get('maximum-words'));
    expect(afterMap.get('fee-budget')).toBe(beforeMap.get('fee-budget'));
    expect(afterMap.get('simultaneous-submissions')).toBe(
      beforeMap.get('simultaneous-submissions'),
    );
  });

  it('extracts only validated scheduler fields without inventing response times', () => {
    const parsed = validatePeerGuidelinesArtifact(
      readFixture('../../public/fictional-nodes/copper-harbor/guidelines.json'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const schedulerEvidence = extractSchedulerEvidenceFromPeerArtifact(parsed.value);
    expect(schedulerEvidence.length).toBeGreaterThan(0);
    expect(schedulerEvidence.some((entry) => entry.field === 'responseTimeDays')).toBe(false);
    expect(
      schedulerEvidence.every((entry) => entry.opportunityId === parsed.value.opportunity.id),
    ).toBe(true);
  });
});
