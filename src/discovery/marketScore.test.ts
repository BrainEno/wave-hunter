import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { TrackedWork } from '../tracker/types';
import { rankCatalogMarketsForWork, scoreOpportunityFit } from './marketScore';

function makeWork(overrides: Partial<TrackedWork> = {}): TrackedWork {
  return {
    id: 'w-fit',
    title: 'Glass Harbor',
    genre: 'fiction',
    wordCount: 3000,
    language: 'en',
    previouslyPublished: false,
    aiDisclosure: 'none',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('Explainable Literary Market Fit Scoring Engine', () => {
  it('ranks non-blocked matching markets ahead of hard-blocked markets deterministically', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const ranked = rankCatalogMarketsForWork(makeWork(), res.value.opportunities, {
      preferFeeFree: true,
    });
    expect(ranked.length).toBe(res.value.opportunities.length);

    // Every non-blocked market must appear before any hard-blocked market
    let seenBlocked = false;
    for (const item of ranked) {
      if (item.hasHardBlock) {
        seenBlocked = true;
        expect(item.tier).toBe('not_recommended');
      } else {
        expect(seenBlocked).toBe(false);
      }
      expect(item.factors).toHaveLength(7);
      expect(item.totalScore).toBeGreaterThanOrEqual(0);
      expect(item.totalScore).toBeLessThanOrEqual(100);
    }
  });

  it('hard-blocks AI-assisted drafting when publisher prohibits AI', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const noAiOpp = res.value.opportunities.find((o) => o.aiPolicy.status === 'disallowed');
    expect(noAiOpp).toBeDefined();
    if (!noAiOpp) return;

    const score = scoreOpportunityFit(makeWork({ aiDisclosure: 'assisted_drafting' }), noAiOpp);
    expect(score.hasHardBlock).toBe(true);
    expect(score.tier).toBe('not_recommended');
    const aiFactor = score.factors.find((f) => f.factorId === 'ai_policy');
    expect(aiFactor?.hardBlock).toBe(true);
  });

  it('respects requireSimultaneousAllowed preference as a hard block', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const noSimOpp = res.value.opportunities.find(
      (o) => o.simultaneousSubmissions === 'disallowed',
    );
    if (!noSimOpp) return;

    const score = scoreOpportunityFit(makeWork(), noSimOpp, {
      requireSimultaneousAllowed: true,
    });
    expect(score.hasHardBlock).toBe(true);
    expect(score.factors.find((f) => f.factorId === 'simultaneous')?.hardBlock).toBe(true);
  });
});
