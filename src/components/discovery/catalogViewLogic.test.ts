import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../../data/realCatalog';
import {
  applyCatalogViewTransforms,
  countQuickFilterMatches,
  matchesQuickFilter,
} from './catalogViewLogic';

describe('Discovery Multi-View Quick Filters & Deterministic Sorting', () => {
  it('computes accurate quick-filter counts and filters real catalog records', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const opps = res.value.opportunities;
    const counts = countQuickFilterMatches(opps);
    expect(counts.verified_only).toBeGreaterThan(0);
    expect(counts.fee_free_open).toBeGreaterThan(0);

    const feeFree = applyCatalogViewTransforms(opps, ['fee_free_open'], 'default');
    expect(feeFree.length).toBe(counts.fee_free_open);
    expect(feeFree.every((o) => matchesQuickFilter(o, 'fee_free_open'))).toBe(true);
  });

  it('sorts publishers alphabetically and by word count descending deterministically', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const opps = res.value.opportunities;
    const az = applyCatalogViewTransforms(opps, [], 'publisher_az');
    expect(az.length).toBe(opps.length);
    for (let i = 1; i < az.length; i += 1) {
      const prev = az[i - 1]!;
      const curr = az[i]!;
      expect(prev.publisher.localeCompare(curr.publisher)).toBeLessThanOrEqual(0);
    }

    const byWords = applyCatalogViewTransforms(opps, [], 'word_count_desc');
    expect(byWords.length).toBe(opps.length);
    const first = byWords[0]!;
    expect(first.wordCount.kind).toBe('known');
  });
});
