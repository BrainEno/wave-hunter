import { describe, expect, it } from 'vitest';
import type { Opportunity } from './opportunity';
import {
  DEFAULT_QUERY,
  findOpportunityById,
  filterOpportunities,
  parseCatalogQuery,
  searchOpportunities,
  sortOpportunities,
} from './catalog';
import { validateOpportunity } from './validation';

/** Build and validate a typed opportunity for filter tests. */
function makeOpportunity(overrides: Record<string, unknown> = {}): Opportunity {
  const raw: Record<string, unknown> = {
    id: 'opp-1',
    publisher: 'Aurora Press',
    title: 'Aurora Fiction Prize',
    opportunityType: 'contest',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: '2026-05-01T00:00:00Z', timezone: 'UTC' },
    wordCount: { kind: 'known', min: 1000, max: 8000 },
    fee: { kind: 'known', amount: 10, currency: 'USD' },
    simultaneousSubmissions: 'allowed',
    previouslyPublished: { kind: 'known', value: false },
    aiPolicy: { status: 'unknown' },
    rightsSummary: 'Demo rights.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-01T00:00:00Z',
    verificationStatus: 'needs_review',
    submissionRequirementsSummary: 'A fiction contest for unpublished work.',
    evidence: [
      {
        sourceId: 'ev-cat',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-01T00:00:00Z',
        claimFields: ['genre'],
        verificationMethod: 'manual',
      },
    ],
    ...overrides,
  };
  const result = validateOpportunity(raw);
  if (!result.ok) {
    throw new Error(
      `Test fixture failed validation: ${result.errors.map((e) => e.message).join('; ')}`,
    );
  }
  return result.value;
}

const CATALOG: readonly Opportunity[] = [
  makeOpportunity({
    id: 'fiction-open',
    publisher: 'Aurora Press',
    title: 'Aurora Fiction Prize',
    genres: ['fiction'],
    status: 'open',
    deadline: { kind: 'known', at: '2026-05-01T00:00:00Z', timezone: 'UTC' },
  }),
  makeOpportunity({
    id: 'poetry-open',
    publisher: 'Lantern Poetry',
    title: 'Lantern Poetry Open',
    genres: ['poetry'],
    status: 'open',
    deadline: { kind: 'unknown' },
    fee: { kind: 'unknown' },
    submissionRequirementsSummary: 'A poetry window for emerging writers only.',
  }),
  makeOpportunity({
    id: 'fiction-closed',
    publisher: 'Harbor Magazine',
    title: 'Harbor Fiction Issue (Closed)',
    genres: ['fiction', 'literary'],
    status: 'closed',
    deadline: { kind: 'known', at: '2026-01-01T00:00:00Z', timezone: 'UTC' },
  }),
  makeOpportunity({
    id: 'poetry-paused',
    publisher: 'Lantern Poetry',
    title: 'Lantern Poetry Paused Window',
    genres: ['poetry'],
    status: 'paused',
    deadline: { kind: 'known', at: '2026-09-01T00:00:00Z', timezone: 'UTC' },
  }),
];

describe('parseCatalogQuery', () => {
  it('returns defaults for an empty query', () => {
    const result = parseCatalogQuery(new URLSearchParams());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(DEFAULT_QUERY);
    }
  });

  it('parses valid filter values', () => {
    const result = parseCatalogQuery(
      new URLSearchParams({
        q: 'poetry',
        genre: 'poetry',
        status: 'open',
        type: 'magazine',
        deadline: 'known',
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.search).toBe('poetry');
      expect(result.value.genre).toBe('poetry');
      expect(result.value.status).toBe('open');
      expect(result.value.type).toBe('magazine');
      expect(result.value.deadline).toBe('known');
    }
  });

  it('rejects an unknown genre filter', () => {
    const result = parseCatalogQuery(new URLSearchParams({ genre: 'romance' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'genre')).toBe(true);
    }
  });

  it('rejects an unknown status filter', () => {
    const result = parseCatalogQuery(new URLSearchParams({ status: 'archived' }));
    expect(result.ok).toBe(false);
  });

  it('rejects an unknown deadline filter', () => {
    const result = parseCatalogQuery(new URLSearchParams({ deadline: 'soon' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path === 'deadline')).toBe(true);
    }
  });

  it('rejects an unknown opportunity type filter', () => {
    const result = parseCatalogQuery(new URLSearchParams({ type: 'zine' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((error) => error.path === 'type')).toBe(true);
  });
});

describe('filterOpportunities', () => {
  it('filters by search text against title, publisher, and summary', () => {
    const byTitle = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, search: 'Aurora' });
    expect(byTitle.map((o) => o.id)).toEqual(['fiction-open']);

    const byPublisher = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, search: 'Lantern' });
    expect(byPublisher).toHaveLength(2);

    const bySummary = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, search: 'emerging' });
    expect(bySummary).toHaveLength(1);
  });

  it('filters by genre', () => {
    const result = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, genre: 'poetry' });
    expect(result.map((o) => o.id)).toEqual(['poetry-open', 'poetry-paused']);
  });

  it('filters by status', () => {
    const result = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, status: 'closed' });
    expect(result.map((o) => o.id)).toEqual(['fiction-closed']);
  });

  it('filters by deadline known vs unknown', () => {
    const known = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, deadline: 'known' });
    expect(known).toHaveLength(3);
    const unknown = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, deadline: 'unknown' });
    expect(unknown.map((o) => o.id)).toEqual(['poetry-open']);
  });

  it('combines multiple filters', () => {
    const result = filterOpportunities(CATALOG, {
      ...DEFAULT_QUERY,
      genre: 'poetry',
      status: 'open',
    });
    expect(result.map((o) => o.id)).toEqual(['poetry-open']);
  });

  it('returns an empty list when nothing matches', () => {
    const result = filterOpportunities(CATALOG, { ...DEFAULT_QUERY, search: 'nomatch' });
    expect(result).toEqual([]);
  });
});

describe('sortOpportunities', () => {
  it('orders known deadlines first (ascending), then unknown', () => {
    const sorted = sortOpportunities(CATALOG);
    expect(sorted[0]?.id).toBe('fiction-closed');
    expect(sorted[1]?.id).toBe('fiction-open');
    expect(sorted[2]?.id).toBe('poetry-paused');
    expect(sorted[3]?.id).toBe('poetry-open');
  });
});

describe('searchOpportunities', () => {
  it('applies filters and sort together', () => {
    const result = searchOpportunities(CATALOG, { ...DEFAULT_QUERY, genre: 'fiction' });
    expect(result.map((o) => o.id)).toEqual(['fiction-closed', 'fiction-open']);
  });
});

describe('findOpportunityById', () => {
  it('finds an opportunity by id', () => {
    const found = findOpportunityById(CATALOG, 'poetry-open');
    expect(found?.title).toBe('Lantern Poetry Open');
  });

  it('returns undefined when the id is absent', () => {
    expect(findOpportunityById(CATALOG, 'missing')).toBeUndefined();
  });
});
