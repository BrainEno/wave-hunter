import { describe, expect, it } from 'vitest';
import {
  ANNUAL_REVIEW_SCHEMA,
  buildAnnualSubmissionReview,
  exportAnnualReviewJson,
  exportAnnualReviewMarkdown,
} from './annualReview';
import type { TrackerState } from './types';

function makeSampleState(): TrackerState {
  return {
    works: [
      {
        id: 'w1',
        title: 'Glass Harbor',
        genre: 'fiction',
        wordCount: 3100,
        language: 'en',
        previouslyPublished: false,
        aiDisclosure: 'none',
        createdAt: '2026-01-05T00:00:00Z',
        updatedAt: '2026-01-05T00:00:00Z',
      },
      {
        id: 'w2',
        title: 'Salt Elegy',
        genre: 'poetry',
        wordCount: 420,
        language: 'en',
        previouslyPublished: false,
        aiDisclosure: 'none',
        createdAt: '2026-02-01T00:00:00Z',
        updatedAt: '2026-02-01T00:00:00Z',
      },
    ],
    submissions: [
      {
        id: 's1',
        workId: 'w1',
        opportunityId: 'opp-a',
        publisherName: 'Harbor Press',
        opportunityTitle: 'Spring Fiction',
        status: 'accepted',
        submittedAt: '2026-02-01',
        decidedAt: '2026-03-15',
        feePaidAmount: 3,
        feePaidCurrency: 'USD',
        rightsExclusivityUntil: '2027-03-15',
        createdAt: '2026-02-01T00:00:00Z',
        updatedAt: '2026-03-15T00:00:00Z',
      },
      {
        id: 's2',
        workId: 'w2',
        opportunityId: 'opp-b',
        publisherName: 'Northern Verse',
        opportunityTitle: 'Poetry Open',
        status: 'rejected',
        submittedAt: '2026-03-01',
        decidedAt: '2026-03-20',
        feePaidAmount: 5,
        feePaidCurrency: 'USD',
        createdAt: '2026-03-01T00:00:00Z',
        updatedAt: '2026-03-20T00:00:00Z',
      },
      {
        id: 's3',
        workId: 'w2',
        opportunityId: 'opp-c',
        publisherName: 'Northern Verse',
        opportunityTitle: 'Autumn Issue',
        status: 'under_review',
        submittedAt: '2026-11-10',
        createdAt: '2026-11-10T00:00:00Z',
        updatedAt: '2026-11-10T00:00:00Z',
      },
    ],
  };
}

describe('Annual Submission Review Generator', () => {
  it('computes accurate counts, latency buckets, fees, and reversion dates for a calendar year', () => {
    const review = buildAnnualSubmissionReview(makeSampleState(), 2026, '2026-12-23T02:00:00Z');

    expect(review.schema).toBe(ANNUAL_REVIEW_SCHEMA);
    expect(review.manuscriptTextIncluded).toBe(false);
    expect(review.totalSubmissions).toBe(3);
    expect(review.acceptedCount).toBe(1);
    expect(review.rejectedCount).toBe(1);
    expect(review.activeCount).toBe(1);
    expect(review.acceptanceRatePercent).toBe(50);
    expect(review.monthlyCadence).toHaveLength(12);
    expect(review.responseLatency.under30Days).toBe(1);
    expect(review.responseLatency.days30To60).toBe(1);
    expect(review.feesByCurrency).toEqual([
      { currency: 'USD', totalPaid: 8, paidCount: 2, avgFeePerPaid: 4 },
    ]);
    expect(review.topPublishers[0]).toEqual({
      publisherName: 'Northern Verse',
      submissionCount: 2,
      acceptedCount: 0,
    });
    expect(review.upcomingReversions).toHaveLength(1);
  });

  it('exports deterministic JSON and bilingual Markdown without manuscript text', () => {
    const review = buildAnnualSubmissionReview(makeSampleState(), 'all', '2026-12-23T02:00:00Z');

    const json = exportAnnualReviewJson(review);
    expect(JSON.parse(json).schema).toBe(ANNUAL_REVIEW_SCHEMA);

    const mdEn = exportAnnualReviewMarkdown(review, 'en');
    expect(mdEn).toContain('WaveHunter Literary Submission Review (All-Time)');
    expect(mdEn).toContain('USD 8.00');
    expect(mdEn).toContain('Glass Harbor');

    const mdZh = exportAnnualReviewMarkdown(review, 'zh-CN');
    expect(mdZh).toContain('WaveHunter 写作者投稿年度复盘报告（全部历史记录）');
    expect(mdZh).toContain('稿件正文包含状态：`false`');
  });
});
