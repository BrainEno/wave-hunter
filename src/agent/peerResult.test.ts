import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluatePeerGuidelines, validatePeerGuidelinesArtifact } from './peerResult';
import { markPeerEvidenceUnverified } from './peerSecurity';

function readFixture(): unknown {
  return JSON.parse(
    readFileSync(new URL('../../public/fictional-peer/guidelines.json', import.meta.url), 'utf8'),
  ) as unknown;
}

describe('fictional peer artifact boundary', () => {
  it('accepts the synthetic fixture and computes a deterministic report', () => {
    const parsed = validatePeerGuidelinesArtifact(readFixture());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const evaluated = evaluatePeerGuidelines(parsed.value, '2026-12-17T12:00:00.000Z');
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.value.opportunityId).toBe('lantern-grove-fiction-demo');
      expect(evaluated.value.rules.some((rule) => rule.officialSourceUrl !== null)).toBe(true);
      expect(evaluated.value.rules.some((rule) => rule.verificationTime !== null)).toBe(true);
    }
  });

  it('downgrades remote evidence before eligibility decisions', () => {
    const parsed = validatePeerGuidelinesArtifact(readFixture());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = evaluatePeerGuidelines(
      { ...parsed.value, evidence: markPeerEvidenceUnverified(parsed.value.evidence) },
      '2026-12-17T12:00:00.000Z',
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.decision).toBe('needs-manual-verification');
      expect(result.value.rules.every((rule) => rule.supportingEvidence.length === 0)).toBe(true);
    }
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
