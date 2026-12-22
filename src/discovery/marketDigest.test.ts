import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { TrackedWork } from '../tracker/types';
import {
  buildMarketDigest,
  exportMarketDigestMarkdown,
  MARKET_DIGEST_SCHEMA,
} from './marketDigest';

function makeWork(): TrackedWork {
  return {
    id: 'w-digest',
    title: 'Winter Almanac',
    genre: 'fiction',
    wordCount: 4200,
    language: 'en',
    previouslyPublished: false,
    aiDisclosure: 'none',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

describe('Bilingual Market Digest & Deadline Radar', () => {
  it('groups eligible markets into fee-free, simultaneous, and verification buckets', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const digest = buildMarketDigest(makeWork(), res.value.opportunities, '2026-12-23T02:00:00Z', {
      preferFeeFree: true,
    });

    expect(digest.schema).toBe(MARKET_DIGEST_SCHEMA);
    expect(digest.manuscriptTextIncluded).toBe(false);
    expect(digest.totalCatalogSize).toBe(res.value.opportunities.length);
    expect(digest.topFeeFree.length).toBeGreaterThan(0);

    const mdEn = exportMarketDigestMarkdown(digest, 'en');
    expect(mdEn).toContain('WaveHunter Market Digest — "Winter Almanac"');
    expect(mdEn).toContain('Top Fee-Free Open Markets');

    const mdZh = exportMarketDigestMarkdown(digest, 'zh-CN');
    expect(mdZh).toContain('WaveHunter 定制投稿机会简报 —《Winter Almanac》');
    expect(mdZh).toContain('免审稿费高适配开放刊物');
  });
});
