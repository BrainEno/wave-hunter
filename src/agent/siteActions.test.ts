import { describe, expect, it } from 'vitest';
import type { Opportunity } from '../domain/opportunity';
import { getSiteAction, getOpportunityAction, searchOpportunitiesAction } from './siteActions';
import { validateOpportunities } from '../domain/validation';

const RAW_OPPORTUNITIES: unknown[] = [
  {
    id: 'demo-a',
    publisher: 'Demo Press',
    title: 'Demo Fiction Open',
    opportunityType: 'magazine',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: '2026-05-01T00:00:00Z', timezone: 'UTC' },
    wordCount: { kind: 'known', min: 1000, max: 5000 },
    fee: { kind: 'known', amount: 0, currency: 'USD' },
    simultaneousSubmissions: 'allowed',
    previouslyPublished: { kind: 'known', value: false },
    aiPolicy: { status: 'unknown' },
    rightsSummary: 'Demo rights.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-01T00:00:00Z',
    verificationStatus: 'verified',
    submissionRequirementsSummary: 'Demo fiction opportunity.',
    evidence: [
      {
        sourceId: 'ev-a',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-01T00:00:00Z',
        claimFields: ['genre'],
        verificationMethod: 'manual',
      },
    ],
  },
  {
    id: 'demo-b',
    publisher: 'Demo Poetry',
    title: 'Demo Poetry Open',
    opportunityType: 'magazine',
    status: 'open',
    genres: ['poetry'],
    languages: ['en'],
    deadline: { kind: 'unknown' },
    wordCount: { kind: 'unknown' },
    fee: { kind: 'unknown' },
    simultaneousSubmissions: 'unknown',
    previouslyPublished: { kind: 'unknown' },
    aiPolicy: { status: 'unknown' },
    rightsSummary: 'Demo rights.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-01T00:00:00Z',
    verificationStatus: 'verified',
    submissionRequirementsSummary: 'Demo poetry opportunity.',
    evidence: [
      {
        sourceId: 'ev-b',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-01T00:00:00Z',
        claimFields: ['genre'],
        verificationMethod: 'manual',
      },
    ],
  },
];

function loadCatalog(): Opportunity[] {
  const result = validateOpportunities(RAW_OPPORTUNITIES);
  if (!result.ok) {
    throw new Error('Test catalog failed validation.');
  }
  return result.value;
}

describe('search_opportunities action', () => {
  const action = searchOpportunitiesAction;
  const catalog = loadCatalog();

  it('is registered as a read action', () => {
    expect(action.effect).toBe('read');
    expect(action.name).toBe('search_opportunities');
  });

  it('filters the catalog by genre and returns summaries', () => {
    const result = action.handler(
      { search: '', genre: 'fiction', status: 'all', type: 'all', deadline: 'all' },
      catalog,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(1);
      expect(result.value[0]?.id).toBe('demo-a');
      expect(result.value[0]?.evidence[0]?.sourceUrl).toBe('https://example.invalid/guidelines');
      expect(result.value[0]?.evidence[0]?.excerpt).toBeNull();
      expect(typeof result.value[0]?.evidence[0]?.verifiedAt).toBe('string');
      expect(typeof result.value[0]?.evidence[0]?.freshnessDays).toBe('number');
    }
  });

  it('returns unknown-deadline opportunities when filtered', () => {
    const result = action.handler(
      { search: '', genre: 'all', status: 'all', type: 'all', deadline: 'unknown' },
      catalog,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.map((s) => s.id)).toEqual(['demo-b']);
    }
  });

  it('rejects malformed input', () => {
    const result = action.handler({ search: 42 }, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'search')).toBe(true);
    }
  });

  it('rejects an invalid genre enum value', () => {
    const result = action.handler(
      { search: '', genre: 'romance', status: 'all', type: 'all', deadline: 'all' },
      catalog,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'genre')).toBe(true);
    }
  });

  it('rejects an invalid status enum value', () => {
    const result = action.handler(
      { search: '', genre: 'all', status: 'pending', type: 'all', deadline: 'all' },
      catalog,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'status')).toBe(true);
    }
  });

  it('rejects an invalid deadline enum value', () => {
    const result = action.handler(
      { search: '', genre: 'all', status: 'all', type: 'all', deadline: 'soon' },
      catalog,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'deadline')).toBe(true);
    }
  });

  it('rejects an invalid type enum value', () => {
    const result = action.handler(
      { search: '', genre: 'all', status: 'all', type: 'journal', deadline: 'all' },
      catalog,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'type')).toBe(true);
    }
  });
});

describe('get_opportunity action', () => {
  const action = getOpportunityAction;
  const catalog = loadCatalog();

  it('returns a full record for a known id', () => {
    const result = action.handler({ id: 'demo-a' }, catalog);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value?.id).toBe('demo-a');
      expect(result.value?.title).toBe('Demo Fiction Open');
      expect(result.value?.evidence[0]?.sourceUrl).toBe('https://example.invalid/guidelines');
      expect(result.value?.evidence[0]?.excerpt).toBeNull();
      expect(result.value?.evidence[0]?.verifiedAt).toBe('2026-12-01T00:00:00Z');
      expect(typeof result.value?.evidence[0]?.freshnessDays).toBe('number');
    }
  });

  it('returns null for an unknown id', () => {
    const result = action.handler({ id: 'missing' }, catalog);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBeNull();
    }
  });

  it('rejects input without an id', () => {
    const result = action.handler({}, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'id')).toBe(true);
    }
  });
});

describe('site action registry', () => {
  it('registers both discovery actions', () => {
    expect(getSiteAction('search_opportunities')).toBeDefined();
    expect(getSiteAction('get_opportunity')).toBeDefined();
    expect(getSiteAction('nonexistent')).toBeUndefined();
  });
});
