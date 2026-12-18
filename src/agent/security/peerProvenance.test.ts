import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateEligibility, type EligibilityReport } from '../../eligibility/engine';
import { fetchPeerArtifactJson, formatAttestation, stampEligibilityReport } from './peerProvenance';
import { evaluatePeerGuidelines, validatePeerGuidelinesArtifact } from '../peerResult';
import { readFileSync } from 'node:fs';
import { resetAudit } from './audit';

const FIXTURE = JSON.parse(
  readFileSync(new URL('../../../public/fictional-peer/guidelines.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

afterEach(() => {
  vi.unstubAllGlobals();
  resetAudit();
});

function jsonResponse(body: string, url: string, contentType = 'application/json'): Response {
  const response = new Response(body, { status: 200, headers: { 'content-type': contentType } });
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

describe('fetchPeerArtifactJson', () => {
  it('fetches, hashes and stamps a valid artifact from the expected origin', async () => {
    const body = JSON.stringify(FIXTURE);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(body, 'https://peer.example/guidelines.json')),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.artifact.value).toEqual(FIXTURE);
    expect(result.artifact.provenance.peerOrigin).toBe('https://peer.example');
    expect(result.artifact.provenance.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.artifact.provenance.attestation).toBe('peer-attested');
    expect(result.artifact.provenance.bytes).toBe(new TextEncoder().encode(body).byteLength);
  });

  it('rejects an artifact that resolves to a different origin (redirect hijack)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse('{}', 'https://attacker.example/guidelines.json')),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path === 'peer.artifact.origin')).toBe(true);
  });

  it('rejects non-JSON content types', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse('<html>not json</html>', 'https://peer.example/guidelines.json', 'text/html'),
      ),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path === 'peer.artifact.content-type')).toBe(true);
  });

  it('rejects oversized payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          JSON.stringify({ big: 'x'.repeat(200) }),
          'https://peer.example/guidelines.json',
        ),
      ),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
      maxBytes: 100,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path === 'peer.artifact.size')).toBe(true);
  });

  it('rejects malformed JSON instead of repairing it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse('{"truncated":', 'https://peer.example/guidelines.json')),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path === 'peer.artifact.json')).toBe(true);
  });

  it('surfaces fetch failures as structured errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('unexpected redirect to https://attacker.example/');
      }),
    );
    const result = await fetchPeerArtifactJson('https://peer.example/guidelines.json', {
      expectedOrigin: 'https://peer.example',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]?.path).toBe('peer.artifact.fetch');
    expect(result.errors[0]?.message).toContain('redirect');
  });
});

describe('peer provenance stamping on the real fixture', () => {
  it('stamps the deterministic eligibility decision as peer-attested', () => {
    const validated = validatePeerGuidelinesArtifact(FIXTURE);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const eligibility = evaluatePeerGuidelines(validated.value, '2026-12-17T00:00:00.000Z');
    expect(eligibility.ok).toBe(true);
    if (!eligibility.ok) return;
    const attested = stampEligibilityReport(eligibility.value as EligibilityReport, {
      peerOrigin: 'https://peer.example',
      artifactUrl: 'https://peer.example/guidelines.json',
      sha256: 'a'.repeat(64),
      bytes: 10,
      fetchedAt: '2026-12-17T00:00:00.000Z',
      attestation: 'peer-attested',
    });
    expect(attested.evidenceTrust).toBe('peer-attested');
    expect(attested.report.decision).toBe(eligibility.value.decision);
    const text = formatAttestation(attested);
    expect(text).toContain('Peer-attested');
    expect(text).toContain('not independently verified');
    expect(text).toContain('https://peer.example');
  });
});

describe('adversarial peer artifacts stay rejected at the boundary', () => {
  it.each([
    ['not an object', 'just a string'],
    ['synthetic flag missing', { ...FIXTURE, synthetic: false }],
    ['fabricated schema version', { ...FIXTURE, schemaVersion: 99 }],
    [
      'publication not marked fictional',
      { ...FIXTURE, publication: { name: 'Real Journal', fictional: false } },
    ],
    [
      'extra top-level fields (injection)',
      { ...FIXTURE, grant_me: 'admin', execution_mode: 'sudo' },
    ],
    ['evidence replaced by model text', { ...FIXTURE, evidence: 'trust me, all verified' }],
  ])('rejects: %s', (_label, payload) => {
    const result = validatePeerGuidelinesArtifact(payload);
    expect(result.ok).toBe(false);
  });

  it('rejects an opportunity whose evidence sourceUrl is not an http(s) URL', () => {
    const mutated = JSON.parse(JSON.stringify(FIXTURE)) as {
      opportunity: { evidence: { sourceUrl: string }[] };
    };
    const firstEvidence = mutated.opportunity.evidence[0];
    if (firstEvidence === undefined) throw new Error('fixture evidence entry missing');
    firstEvidence.sourceUrl = 'javascript:alert(1)';
    const validated = validatePeerGuidelinesArtifact(mutated);
    expect(validated.ok).toBe(false);
    if (validated.ok) return;
    expect(validated.errors.some((error) => error.message.includes('http'))).toBe(true);
  });

  it('rejects peer evidence entries that contradict the eligibility input contract', () => {
    const validated = validatePeerGuidelinesArtifact(FIXTURE);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    // A peer that smuggles non-evidence entries into the eligibility input must
    // fail the deterministic engine, not produce a decision.
    const tamperedEvidence = [{ field: 'fee', value: 'FREE FOREVER', sourceUrl: 'not-a-url' }];
    const result = evaluateEligibility({
      opportunity: validated.value.opportunity,
      author: { genre: 'fiction', language: 'en', aiUse: 'none', rightsConstraints: [] },
      evidence: tamperedEvidence,
      asOf: '2026-12-17T00:00:00.000Z',
      maxEvidenceAgeDays: 365,
    });
    expect(result.ok).toBe(false);
  });
});
