import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { Opportunity } from '../domain/opportunity';
import type { TrackedWork, TrackerState } from '../tracker/types';
import { generateLiteraryCorrespondence } from './correspondence';
import { buildSubmissionPreflight } from './preflight';

function getRealOpps(): readonly Opportunity[] {
  const loaded = loadRealCatalog();
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('realCatalog failed to load');
  return loaded.value.opportunities;
}

function makeWork(overrides: Partial<TrackedWork> = {}): TrackedWork {
  return {
    id: 'w-1',
    title: 'Glass Harbor',
    genre: 'fiction',
    wordCount: 3200,
    language: 'en',
    previouslyPublished: false,
    aiDisclosure: 'none',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('Submission Pre-Flight Readiness Checker', () => {
  it('blocks when genre or word count fails, and passes when aligned with no conflicts', () => {
    const opps = getRealOpps();
    const map = new Map(opps.map((o) => [o.id, o]));
    const openFiction = opps.find(
      (o) =>
        o.status === 'open' &&
        o.verificationStatus === 'verified' &&
        o.genres.includes('fiction') &&
        o.wordCount.kind === 'known' &&
        (o.wordCount.min === null || o.wordCount.min <= 3200) &&
        o.wordCount.max !== null &&
        o.wordCount.max >= 3500,
    );
    expect(openFiction).toBeDefined();
    if (!openFiction) return;

    const emptyTracker: TrackerState = { works: [makeWork()], submissions: [] };
    const goodReport = buildSubmissionPreflight(
      makeWork({ wordCount: 3200, genre: 'fiction' }),
      openFiction,
      emptyTracker,
      map,
      '2026-12-23T00:00:00Z',
    );
    expect(goodReport.readyToSubmit).toBe(true);
    expect(goodReport.blockingCount).toBe(0);

    const tooLongReport = buildSubmissionPreflight(
      makeWork({ wordCount: 99_000, genre: 'fiction' }),
      openFiction,
      emptyTracker,
      map,
      '2026-12-23T00:00:00Z',
    );
    expect(tooLongReport.readyToSubmit).toBe(false);
    expect(tooLongReport.items.some((i) => i.id === 'word-count-out-of-bounds')).toBe(true);
  });
});

describe('Bilingual-Annotated Literary Correspondence Builder', () => {
  it('generates cover letter with rounded word count and simultaneous disclosure', () => {
    const res = generateLiteraryCorrespondence({
      kind: 'cover_letter',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'speculative',
      wordCount: 3240,
      publisherName: 'Clarkesworld',
      opportunityTitle: 'Clarkesworld Fiction',
      isSimultaneous: true,
    });
    expect(res.manuscriptTextIncluded).toBe(false);
    expect(res.subjectEn).toContain('Glass Harbor');
    expect(res.bodyEn).toContain('3,200 words');
    expect(res.bodyEn).toContain('simultaneous submission');
    expect(res.annotations.length).toBeGreaterThanOrEqual(2);
  });

  it('generates withdrawal notice, status query, and rights clarification emails', () => {
    const withdraw = generateLiteraryCorrespondence({
      kind: 'withdrawal_notice',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'AGNI',
      opportunityTitle: 'AGNI Fiction',
      submittedDateIso: '2026-10-01',
    });
    expect(withdraw.bodyEn).toContain('respectfully withdraw');
    expect(withdraw.bodyEn).toContain('2026-10-01');

    const query = generateLiteraryCorrespondence({
      kind: 'status_query',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'AGNI',
      opportunityTitle: 'AGNI Fiction',
      submittedDateIso: '2026-08-15',
    });
    expect(query.bodyEn).toContain('politely inquire');

    const rights = generateLiteraryCorrespondence({
      kind: 'rights_clarification',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'AGNI',
      opportunityTitle: 'AGNI Fiction',
      rightsQuestionsEn: ['Do I keep Chinese translation rights?'],
    });
    expect(rights.bodyEn).toContain('1. Do I keep Chinese translation rights?');
  });
});
