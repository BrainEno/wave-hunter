import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { Opportunity } from '../domain/opportunity';
import {
  buildWaveReplacementQueue,
  computeBudgetForecast,
  computeResponseForecast,
} from './forecaster';
import type { SubmissionRecord, TrackedWork, TrackerState } from './types';

function getRealOpps(): readonly Opportunity[] {
  const res = loadRealCatalog();
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error('realCatalog failed');
  return res.value.opportunities;
}

function makeWork(overrides: Partial<TrackedWork> = {}): TrackedWork {
  return {
    id: 'w-1',
    title: 'Harbor of Salt',
    genre: 'fiction',
    wordCount: 2800,
    language: 'en',
    previouslyPublished: false,
    aiDisclosure: 'none',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

function makeSub(overrides: Partial<SubmissionRecord> = {}): SubmissionRecord {
  return {
    id: 's-1',
    workId: 'w-1',
    opportunityId: 'opp-1',
    publisherName: 'Example Review',
    opportunityTitle: 'Fiction Open',
    status: 'submitted',
    submittedAt: '2026-10-01',
    expectedResponseDays: 60,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

describe('Wave Replacement Queue & Budget Forecaster', () => {
  it('computes multi-currency fee spend, planned catalog fees, and over-budget detection', () => {
    const opps = getRealOpps();
    const oppMap = new Map(opps.map((o) => [o.id, o]));
    const paidOpp = opps.find((o) => o.fee.kind === 'known' && o.fee.amount > 0);
    expect(paidOpp).toBeDefined();
    if (!paidOpp || paidOpp.fee.kind !== 'known') return;

    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 's-paid',
          status: 'submitted',
          feePaidAmount: 15,
          feePaidCurrency: 'USD',
        }),
        makeSub({
          id: 's-planned',
          opportunityId: paidOpp.id,
          publisherName: paidOpp.publisher,
          opportunityTitle: paidOpp.title,
          status: 'planned',
        }),
      ],
    };

    const forecast = computeBudgetForecast(state, oppMap, [{ currency: 'USD', maxAmount: 10 }]);
    const usd = forecast.find((r) => r.currency === 'USD');
    expect(usd).toBeDefined();
    expect(usd!.spentAmount).toBe(15);
    expect(usd!.overBudget).toBe(true);
    expect(usd!.remainingHeadroom).toBeLessThan(0);
  });

  it('forecasts response windows and flags overdue submissions cleanly', () => {
    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 's-overdue',
          submittedAt: '2026-09-01',
          expectedResponseDays: 60,
          status: 'submitted',
        }),
        makeSub({
          id: 's-fresh',
          submittedAt: '2026-12-10',
          expectedResponseDays: 90,
          status: 'under_review',
        }),
        makeSub({
          id: 's-rejected',
          submittedAt: '2026-08-01',
          expectedResponseDays: 30,
          status: 'rejected',
        }),
      ],
    };

    const forecast = computeResponseForecast(state, '2026-12-23T00:00:00Z');
    expect(forecast).toHaveLength(2);
    expect(forecast[0]!.submissionId).toBe('s-overdue');
    expect(forecast[0]!.isOverdue).toBe(true);
    expect(forecast[1]!.submissionId).toBe('s-fresh');
    expect(forecast[1]!.isOverdue).toBe(false);
  });

  it('builds a conflict-free wave replacement queue excluding already-visited markets', () => {
    const opps = getRealOpps();
    const firstFiction = opps.find((o) => o.genres.includes('fiction') && o.status === 'open');
    expect(firstFiction).toBeDefined();
    if (!firstFiction) return;

    const work = makeWork({ genre: 'fiction', wordCount: 2500 });
    const state: TrackerState = {
      works: [work],
      submissions: [
        makeSub({
          id: 's-rej',
          opportunityId: firstFiction.id,
          publisherName: firstFiction.publisher,
          opportunityTitle: firstFiction.title,
          status: 'rejected',
        }),
      ],
    };

    const plan = buildWaveReplacementQueue(work, state, opps, '2026-12-23T00:00:00Z', 5);
    expect(plan.rejectedOrWithdrawnCount).toBe(1);
    expect(plan.activeSubmissionCount).toBe(0);
    expect(plan.candidates.length).toBeGreaterThan(0);
    expect(plan.candidates.every((c) => c.opportunityId !== firstFiction.id)).toBe(true);
    // Candidates are sorted descending by priorityScore
    for (let i = 1; i < plan.candidates.length; i++) {
      expect(plan.candidates[i - 1]!.priorityScore).toBeGreaterThanOrEqual(
        plan.candidates[i]!.priorityScore,
      );
    }
  });
});
