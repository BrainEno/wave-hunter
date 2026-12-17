import { describe, expect, it } from 'vitest';
import type { Opportunity } from '../domain/opportunity';
import { validateOpportunity } from '../domain/validation';
import { scheduleSubmissions } from './scheduler';
import type { AuthorAttributes } from '../eligibility/types';

function makeOpportunity(overrides: Record<string, unknown> = {}): Opportunity {
  const raw: Record<string, unknown> = {
    id: 'opp-1',
    publisher: 'Test Press',
    title: 'Test Opportunity',
    opportunityType: 'magazine',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: '2026-12-31T23:59:00Z', timezone: 'UTC' },
    wordCount: { kind: 'known', min: 1000, max: 8000 },
    fee: { kind: 'known', amount: 0, currency: 'USD' },
    simultaneousSubmissions: 'allowed',
    previouslyPublished: { kind: 'known', value: false },
    aiPolicy: { status: 'allowed', sourceUrl: 'https://example.invalid/ai' },
    rightsSummary: 'First-serial rights.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-01T00:00:00Z',
    verificationStatus: 'verified',
    submissionRequirementsSummary: 'Fiction.',
    evidence: [
      {
        sourceId: 'ev-1',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-01T00:00:00Z',
        claimFields: [
          'genres',
          'languages',
          'wordCount',
          'deadline',
          'fee',
          'previouslyPublished',
          'simultaneousSubmissions',
          'aiPolicy',
        ],
        excerpt: 'Fiction, no fee.',
        verificationMethod: 'manual',
      },
    ],
    ...overrides,
  };
  const result = validateOpportunity(raw);
  if (!result.ok) {
    throw new Error(`Fixture failed validation: ${result.errors.map((e) => e.message).join('; ')}`);
  }
  return result.value;
}

const AUTHOR: AuthorAttributes = {
  genre: 'fiction',
  language: 'en',
  wordCount: 5000,
  previouslyPublished: false,
  allowsSimultaneousSubmission: true,
  maxFee: 100,
  aiPolicyConcerned: false,
};

const NOW = '2026-12-10T00:00:00Z';

describe('scheduler — deterministic ordering', () => {
  it('orders by earliest deadline first', () => {
    const late = makeOpportunity({
      id: 'late',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const early = makeOpportunity({
      id: 'early',
      deadline: { kind: 'known', at: '2026-12-15T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [late, early],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order.map((e) => e.opportunityId)).toEqual(['early', 'late']);
  });

  it('is deterministic: the same input yields the same order', () => {
    const opps = [
      makeOpportunity({
        id: 'a',
        deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
      }),
      makeOpportunity({
        id: 'b',
        deadline: { kind: 'known', at: '2026-12-15T00:00:00Z', timezone: 'UTC' },
      }),
      makeOpportunity({
        id: 'c',
        deadline: { kind: 'known', at: '2026-12-20T00:00:00Z', timezone: 'UTC' },
      }),
    ];
    const run = () =>
      scheduleSubmissions({
        opportunities: opps,
        author: AUTHOR,
        budget: 100,
        now: NOW,
        expectedResponseTimes: {},
      });
    const first = run();
    const second = run();
    expect(first.order.map((e) => e.opportunityId)).toEqual(
      second.order.map((e) => e.opportunityId),
    );
  });

  it('returns an empty order for an empty catalog', () => {
    const result = scheduleSubmissions({
      opportunities: [],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order).toEqual([]);
    expect(result.excluded).toEqual([]);
    expect(result.totalFee).toBe(0);
  });
});

describe('scheduler — budget', () => {
  it('schedules within budget and excludes the rest with a reason', () => {
    const free = makeOpportunity({
      id: 'free',
      fee: { kind: 'known', amount: 0, currency: 'USD' },
    });
    const cheap = makeOpportunity({
      id: 'cheap',
      fee: { kind: 'known', amount: 20, currency: 'USD' },
    });
    const pricey = makeOpportunity({
      id: 'pricey',
      fee: { kind: 'known', amount: 90, currency: 'USD' },
    });
    const result = scheduleSubmissions({
      opportunities: [free, cheap, pricey],
      author: AUTHOR,
      budget: 50,
      now: NOW,
      expectedResponseTimes: {},
    });
    const scheduledIds = result.order.map((e) => e.opportunityId);
    expect(scheduledIds).toContain('free');
    expect(scheduledIds).toContain('cheap');
    expect(scheduledIds).not.toContain('pricey');
    expect(result.excluded.some((e) => e.opportunityId === 'pricey')).toBe(true);
    expect(result.totalFee).toBeLessThanOrEqual(50);
  });

  it('handles zero-fee and paid opportunities together', () => {
    const paid = makeOpportunity({
      id: 'paid',
      fee: { kind: 'known', amount: 10, currency: 'USD' },
    });
    const result = scheduleSubmissions({
      opportunities: [paid],
      author: AUTHOR,
      budget: 10,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order).toHaveLength(1);
    expect(result.totalFee).toBe(10);
  });
});

describe('scheduler — simultaneous-submission constraints', () => {
  it('schedules disallowed opportunities sequentially when response times are known', () => {
    const a = makeOpportunity({
      id: 'a',
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: { a: { days: 30 }, b: { days: 30 } },
    });
    // Both scheduled, both flagged for sequential handling, no overlap.
    expect(result.order).toHaveLength(2);
    expect(result.order.every((e) => e.requiresSequentialHandling)).toBe(true);
  });

  it('excludes a second no-overlap opportunity when the first response time is unknown', () => {
    const a = makeOpportunity({
      id: 'a',
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: { a: { kind: 'unknown' }, b: { days: 30 } },
    });
    expect(result.order.map((e) => e.opportunityId)).toEqual(['a']);
    expect(result.excluded.some((e) => e.opportunityId === 'b')).toBe(true);
    expect(result.assumptions.length).toBeGreaterThan(0);
  });

  it('treats conditional and unknown policies conservatively as no-overlap', () => {
    const a = makeOpportunity({
      id: 'a',
      simultaneousSubmissions: 'conditional',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      simultaneousSubmissions: 'unknown',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: { a: { days: 14 }, b: { days: 14 } },
    });
    expect(result.order.every((e) => e.requiresSequentialHandling)).toBe(true);
    expect(result.assumptions.some((s) => s.includes('conditional or unknown'))).toBe(true);
  });

  it('does not require sequential handling for allowed policies', () => {
    const a = makeOpportunity({
      id: 'a',
      simultaneousSubmissions: 'allowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      simultaneousSubmissions: 'allowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order).toHaveLength(2);
    expect(result.order.every((e) => e.requiresSequentialHandling === false)).toBe(true);
  });
});

describe('scheduler — eligibility filtering and overlapping windows', () => {
  it('excludes opportunities that are not eligible', () => {
    const bad = makeOpportunity({ id: 'bad', genres: ['poetry'] });
    const good = makeOpportunity({ id: 'good', genres: ['fiction'] });
    const result = scheduleSubmissions({
      opportunities: [bad, good],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order.map((e) => e.opportunityId)).toEqual(['good']);
    expect(result.excluded.some((e) => e.opportunityId === 'bad')).toBe(true);
  });

  it('excludes opportunities whose window has closed', () => {
    const closed = makeOpportunity({ id: 'closed', status: 'closed' });
    const result = scheduleSubmissions({
      opportunities: [closed],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    expect(result.order).toHaveLength(0);
    expect(result.excluded.some((e) => e.opportunityId === 'closed')).toBe(true);
  });

  it('handles overlapping submission windows without fabricating dates', () => {
    const a = makeOpportunity({
      id: 'a',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: { a: { days: 10 }, b: { days: 10 } },
    });
    expect(result.order).toHaveLength(2);
    // No fabricated dates: the result exposes only positions and fees.
    for (const entry of result.order) {
      expect(entry).not.toHaveProperty('submittedAt');
    }
  });
});

describe('scheduler — multiple constraints and duplicates', () => {
  it('applies budget and simultaneous constraints simultaneously', () => {
    const a = makeOpportunity({
      id: 'a',
      fee: { kind: 'known', amount: 40, currency: 'USD' },
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'b',
      fee: { kind: 'known', amount: 40, currency: 'USD' },
      simultaneousSubmissions: 'disallowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const c = makeOpportunity({
      id: 'c',
      fee: { kind: 'known', amount: 40, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b, c],
      author: AUTHOR,
      budget: 80,
      now: NOW,
      expectedResponseTimes: { a: { days: 10 }, b: { days: 10 }, c: { days: 10 } },
    });
    // Budget 80 allows at most two 40-fee items; a and b are sequential (no
    // overlap), c is allowed. The order stays within budget.
    expect(result.totalFee).toBeLessThanOrEqual(80);
    expect(result.order.length).toBeGreaterThanOrEqual(1);
  });

  it('handles duplicate opportunities deterministically', () => {
    const a = makeOpportunity({
      id: 'dup',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const b = makeOpportunity({
      id: 'dup',
      deadline: { kind: 'known', at: '2026-12-31T00:00:00Z', timezone: 'UTC' },
    });
    const result = scheduleSubmissions({
      opportunities: [a, b],
      author: AUTHOR,
      budget: 100,
      now: NOW,
      expectedResponseTimes: {},
    });
    // Both are eligible and identical; both are scheduled (the scheduler does
    // not deduplicate, but the order is deterministic).
    expect(result.order).toHaveLength(2);
  });
});
