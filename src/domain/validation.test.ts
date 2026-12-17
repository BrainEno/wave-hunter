import { describe, expect, it } from 'vitest';
import { validateCatalog, validateOpportunities, validateOpportunity } from './validation';

/** Build a valid raw opportunity object, with optional overrides for tests. */
function rawOpportunity(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'test-001',
    publisher: 'Test Press',
    title: 'Test Opportunity',
    opportunityType: 'magazine',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: '2026-03-31T23:59:00Z', timezone: 'UTC' },
    wordCount: { kind: 'known', min: 1000, max: 7500 },
    fee: { kind: 'known', amount: 0, currency: 'USD' },
    simultaneousSubmissions: 'allowed',
    previouslyPublished: { kind: 'known', value: false },
    aiPolicy: {
      status: 'conditional',
      summary: 'AI assistance allowed.',
      sourceUrl: 'https://example.invalid/guidelines',
    },
    rightsSummary: 'Demo rights summary.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-10T00:00:00Z',
    verificationStatus: 'verified',
    submissionRequirementsSummary: 'Demo requirements.',
    evidence: [
      {
        sourceId: 'ev-1',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-10T00:00:00Z',
        claimFields: ['deadline'],
        verificationMethod: 'manual',
      },
    ],
    ...overrides,
  };
}

describe('validateOpportunity', () => {
  it('accepts a fully valid opportunity', () => {
    const result = validateOpportunity(rawOpportunity());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe('test-001');
      expect(result.value.deadline.kind).toBe('known');
      expect(result.value.fee.kind).toBe('known');
    }
  });

  it('accepts an unknown deadline without fabricating a date', () => {
    const result = validateOpportunity(rawOpportunity({ deadline: { kind: 'unknown' } }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.deadline).toEqual({ kind: 'unknown' });
    }
  });

  it('accepts an unknown fee without defaulting to free', () => {
    const result = validateOpportunity(rawOpportunity({ fee: { kind: 'unknown' } }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.fee).toEqual({ kind: 'unknown' });
    }
  });

  it('accepts an unknown AI policy without treating it as allowed', () => {
    const result = validateOpportunity(rawOpportunity({ aiPolicy: { status: 'unknown' } }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.aiPolicy.status).toBe('unknown');
    }
  });

  it('rejects a non-object input', () => {
    const result = validateOpportunity('not-an-object');
    expect(result.ok).toBe(false);
  });

  it('rejects a missing required field', () => {
    const raw = rawOpportunity();
    delete raw['publisher'];
    const result = validateOpportunity(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'publisher')).toBe(true);
    }
  });

  it('rejects an invalid opportunity type enum', () => {
    const result = validateOpportunity(rawOpportunity({ opportunityType: 'unknown_type' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'opportunityType')).toBe(true);
    }
  });

  it('rejects a known deadline with a missing timezone', () => {
    const result = validateOpportunity(
      rawOpportunity({ deadline: { kind: 'known', at: '2026-03-31T23:59:00Z' } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'deadline.timezone')).toBe(true);
    }
  });

  it('rejects an invalid ISO timestamp in lastVerifiedAt', () => {
    const result = validateOpportunity(rawOpportunity({ lastVerifiedAt: 'not-a-date' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'lastVerifiedAt')).toBe(true);
    }
  });

  it('rejects a negative fee amount', () => {
    const result = validateOpportunity(
      rawOpportunity({ fee: { kind: 'known', amount: -5, currency: 'USD' } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'fee.amount')).toBe(true);
    }
  });

  it('rejects a concrete AI policy without a source URL', () => {
    const result = validateOpportunity(
      rawOpportunity({ aiPolicy: { status: 'allowed', summary: 'no source' } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'aiPolicy.sourceUrl')).toBe(true);
    }
  });

  it('rejects an invalid genre in the genres array', () => {
    const result = validateOpportunity(rawOpportunity({ genres: ['romance'] }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.startsWith('genres'))).toBe(true);
    }
  });

  it('rejects a word-count range where min exceeds max', () => {
    const result = validateOpportunity(
      rawOpportunity({ wordCount: { kind: 'known', min: 9000, max: 5000 } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'wordCount')).toBe(true);
    }
  });

  it('rejects a malformed evidence array', () => {
    const result = validateOpportunity(rawOpportunity({ evidence: 'not-an-array' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'evidence')).toBe(true);
    }
  });

  it('rejects non-http URL schemes and malformed hostless URLs', () => {
    for (const officialSubmissionUrl of ['javascript:alert(1)', 'file:///tmp/x', 'https://']) {
      const result = validateOpportunity(rawOpportunity({ officialSubmissionUrl }));
      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.errors.some((error) => error.path === 'officialSubmissionUrl')).toBe(true);
    }
  });

  it('rejects impossible ISO timestamps and invalid IANA zones', () => {
    const impossibleDate = validateOpportunity(
      rawOpportunity({ lastVerifiedAt: '2026-02-30T10:00:00Z' }),
    );
    expect(impossibleDate.ok).toBe(false);
    const invalidZone = validateOpportunity(
      rawOpportunity({
        deadline: { kind: 'known', at: '2026-03-31T23:59:00Z', timezone: 'Mars/Olympus' },
      }),
    );
    expect(invalidZone.ok).toBe(false);
    if (!invalidZone.ok)
      expect(invalidZone.errors.some((error) => error.path === 'deadline.timezone')).toBe(true);
  });

  it('distinguishes explicit null from an absent optional value', () => {
    const raw = rawOpportunity();
    const evidence = raw['evidence'];
    expect(Array.isArray(evidence)).toBe(true);
    if (Array.isArray(evidence)) {
      const first = evidence[0];
      expect(typeof first).toBe('object');
      if (typeof first === 'object' && first !== null) first['publishedOrUpdatedAt'] = null;
    }
    const result = validateOpportunity(raw);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.path === 'evidence[0].publishedOrUpdatedAt')).toBe(
        true,
      );
  });

  it('rejects a verified record with no source evidence', () => {
    const result = validateOpportunity(rawOpportunity({ evidence: [] }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((error) => error.path === 'evidence')).toBe(true);
  });

  it('does not silently drop malformed evidence entries', () => {
    const result = validateOpportunity(
      rawOpportunity({ evidence: [{ sourceId: 'missing-fields' }] }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.path.startsWith('evidence[0]'))).toBe(true);
  });

  it('rejects an invalid previouslyPublished tri-state value', () => {
    const result = validateOpportunity(
      rawOpportunity({ previouslyPublished: { kind: 'known', value: 'yes' } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'previouslyPublished.value')).toBe(true);
    }
  });
});

describe('validateOpportunities', () => {
  it('validates a list of valid opportunities', () => {
    const result = validateOpportunities([rawOpportunity(), rawOpportunity({ id: 'test-002' })]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(2);
    }
  });

  it('rejects a list containing a malformed record', () => {
    const bad = rawOpportunity({ id: 'bad' });
    delete bad['title'];
    const result = validateOpportunities([rawOpportunity(), bad]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('title'))).toBe(true);
    }
  });

  it('rejects duplicate opportunity identifiers instead of silently dropping one', () => {
    const result = validateOpportunities([rawOpportunity(), rawOpportunity()]);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(
        result.errors.some((error) => error.message.includes('Duplicate opportunity id')),
      ).toBe(true);
  });
});

describe('validateCatalog', () => {
  it('validates a catalog with synthetic demo provenance', () => {
    const result = validateCatalog({
      provenance: { kind: 'synthetic_demo', note: 'Demo data.' },
      opportunities: [rawOpportunity()],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.provenance.kind).toBe('synthetic_demo');
      expect(result.value.opportunities).toHaveLength(1);
    }
  });

  it('rejects a catalog with an invalid provenance label', () => {
    const result = validateCatalog({
      provenance: { kind: 'live', note: 'Demo data.' },
      opportunities: [rawOpportunity()],
    });
    expect(result.ok).toBe(false);
  });

  it('rejects a catalog without an opportunities array', () => {
    const result = validateCatalog({ provenance: { kind: 'synthetic_demo', note: 'Demo.' } });
    expect(result.ok).toBe(false);
  });
});

describe('validateOpportunity — URL and protocol enforcement', () => {
  it('rejects a non-http(s) official submission URL', () => {
    const result = validateOpportunity(
      rawOpportunity({ officialSubmissionUrl: 'ftp://example.invalid/submit' }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'officialSubmissionUrl')).toBe(true);
    }
  });

  it('rejects a non-URL official submission URL', () => {
    const result = validateOpportunity(rawOpportunity({ officialSubmissionUrl: 'not a url' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'officialSubmissionUrl')).toBe(true);
    }
  });

  it('rejects an evidence source URL with a non-http(s) protocol', () => {
    const result = validateOpportunity(
      rawOpportunity({
        evidence: [
          {
            sourceId: 'ev-1',
            sourceUrl: 'javascript:alert(1)',
            sourceType: 'official_guidelines',
            retrievedAt: '2026-12-10T00:00:00Z',
            claimFields: ['deadline'],
            verificationMethod: 'manual',
          },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('sourceUrl'))).toBe(true);
    }
  });
});

describe('validateOpportunity — timezone enforcement', () => {
  it('rejects a known deadline with an invalid IANA timezone', () => {
    const result = validateOpportunity(
      rawOpportunity({
        deadline: { kind: 'known', at: '2026-03-31T23:59:00Z', timezone: 'Not/AZone' },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'deadline.timezone')).toBe(true);
    }
  });

  it('accepts a known deadline with a valid IANA timezone', () => {
    const result = validateOpportunity(
      rawOpportunity({
        deadline: { kind: 'known', at: '2026-03-31T23:59:00Z', timezone: 'America/New_York' },
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('validateOpportunity — enum and contradiction enforcement', () => {
  it('rejects an invalid status enum', () => {
    const result = validateOpportunity(rawOpportunity({ status: 'pending_review' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'status')).toBe(true);
    }
  });

  it('rejects an invalid simultaneousSubmissions enum', () => {
    const result = validateOpportunity(rawOpportunity({ simultaneousSubmissions: 'maybe' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'simultaneousSubmissions')).toBe(true);
    }
  });

  it('rejects a verified record that carries no evidence (contradiction)', () => {
    const result = validateOpportunity(rawOpportunity({ evidence: [] }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(
        result.errors.some((e) => e.path === 'evidence' && e.message.includes('evidence')),
      ).toBe(true);
    }
  });

  it('does not flag an unverified record that carries no evidence', () => {
    const result = validateOpportunity(
      rawOpportunity({ verificationStatus: 'needs_review', evidence: [] }),
    );
    expect(result.ok).toBe(true);
  });

  it('rejects a malformed evidence entry rather than silently dropping it', () => {
    const result = validateOpportunity(
      rawOpportunity({
        evidence: [
          {
            sourceId: 'ev-bad',
            sourceType: 'not-a-valid-type',
            retrievedAt: '2026-12-10T00:00:00Z',
            claimFields: [],
            verificationMethod: 'manual',
          },
        ],
      }),
    );
    expect(result.ok).toBe(false);
  });

  it('distinguishes a missing deadline object from an unknown deadline', () => {
    const result = validateOpportunity(rawOpportunity({ deadline: undefined }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'deadline')).toBe(true);
    }
  });
});
