import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SPECULATIVE_SHORT_STORY_PROFILE,
  evaluatePeerGuidelines,
  validateNormalizedEvidenceOutput,
  validatePeerGuidelinesArtifact,
} from './peerResult';

function readFixture(relativePath = '../../public/fictional-peer/guidelines.json'): unknown {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8')) as unknown;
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
