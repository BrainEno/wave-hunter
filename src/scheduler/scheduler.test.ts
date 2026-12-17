import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scheduleSubmissions } from './scheduler';

const AS_OF = '2026-12-01T00:00:00Z';
function opportunity(
  id: string,
  fee: number,
  policy: 'allowed' | 'disallowed' | 'conditional' | 'unknown' = 'allowed',
  deadline = '2027-01-01T00:00:00Z',
) {
  return {
    id,
    publisher: `Publisher ${id}`,
    title: `Call ${id}`,
    opportunityType: 'magazine',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: deadline, timezone: 'UTC' },
    wordCount: { kind: 'known', min: 0, max: 100000 },
    fee: { kind: 'known', amount: fee, currency: 'USD' },
    simultaneousSubmissions: policy,
    previouslyPublished: { kind: 'unknown' },
    aiPolicy: { status: 'unknown' },
    rightsSummary: 'Rights not assessed.',
    officialSubmissionUrl: 'https://publisher.example/submit',
    lastVerifiedAt: AS_OF,
    verificationStatus: 'needs_review',
    submissionRequirementsSummary: 'Test opportunity.',
    evidence: [],
  };
}
function evidenceFor(
  id: string,
  fee: number,
  policy: 'allowed' | 'disallowed' | 'conditional' | 'unknown' = 'allowed',
  responseDays?: number,
  deadline = '2027-01-01T00:00:00Z',
) {
  const items: { field: string; value: unknown }[] = [
    { field: 'status', value: 'open' },
    { field: 'fee', value: { kind: 'known', amount: fee, currency: 'USD' } },
    { field: 'simultaneousSubmissions', value: policy },
    { field: 'deadline', value: { kind: 'known', at: deadline, timezone: 'UTC' } },
  ];
  if (responseDays !== undefined) items.push({ field: 'responseTimeDays', value: responseDays });
  return items.map((item) => ({
    opportunityId: id,
    ...item,
    sourceUrl: 'https://publisher.example/guidelines',
    excerpt: `Official ${item.field} policy.`,
    verifiedAt: AS_OF,
    sourceType: 'official_guidelines',
    status: 'verified',
  }));
}
function input(
  opportunities: unknown[],
  evidence: unknown,
  options: { budget?: number; simultaneous?: boolean | null } = {},
) {
  return {
    work: {
      wordCount: 1000,
      simultaneousSubmissionsAllowed:
        options.simultaneous === undefined ? true : options.simultaneous,
      budget: { amount: options.budget ?? 100, currency: 'USD' },
    },
    opportunities,
    evidence,
    asOf: AS_OF,
    maxEvidenceAgeDays: 30,
  };
}

describe('deterministic submission scheduler', () => {
  it('sorts repeatably by closing time, then fee and id', () => {
    const records = [
      opportunity('later', 0, 'allowed', '2027-02-01T00:00:00Z'),
      opportunity('early-b', 5),
      opportunity('early-a', 2),
    ];
    const ev = [
      ...evidenceFor('later', 0, 'allowed', undefined, '2027-02-01T00:00:00Z'),
      ...evidenceFor('early-b', 5),
      ...evidenceFor('early-a', 2),
    ];
    const first = scheduleSubmissions(input(records, ev));
    const second = scheduleSubmissions(input(records, ev));
    expect(first).toEqual(second);
    expect(first.ok && first.value.scheduled.map((item) => item.opportunityId)).toEqual([
      'early-a',
      'early-b',
      'later',
    ]);
  });

  it('never exceeds budget and reports exhausted opportunities', () => {
    const records = [opportunity('one', 6), opportunity('two', 5)];
    const ev = [...evidenceFor('one', 6), ...evidenceFor('two', 5)];
    const result = scheduleSubmissions(input(records, ev, { budget: 10 }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.budgetUsed).toBeLessThanOrEqual(10);
      expect(result.value.unscheduled[0]?.reason).toContain('budget');
    }
  });

  it('does not overlap submissions when the author forbids simultaneous submission', () => {
    const records = [opportunity('one', 0, 'disallowed'), opportunity('two', 0, 'disallowed')];
    const ev = [
      ...evidenceFor('one', 0, 'disallowed', 14),
      ...evidenceFor('two', 0, 'disallowed', 14),
    ];
    const result = scheduleSubmissions(input(records, ev, { simultaneous: false }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.scheduled).toHaveLength(2);
      expect(
        Date.parse(result.value.scheduled[1]?.plannedAt ?? '') -
          Date.parse(result.value.scheduled[0]?.plannedAt ?? ''),
      ).toBe(14 * 86_400_000);
    }
  });

  it('does not assume response time when sequencing is required', () => {
    const records = [opportunity('one', 0, 'disallowed'), opportunity('two', 0, 'disallowed')];
    const ev = [...evidenceFor('one', 0, 'disallowed'), ...evidenceFor('two', 0, 'disallowed')];
    const result = scheduleSubmissions(input(records, ev, { simultaneous: false }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.scheduled).toHaveLength(1);
      expect(result.value.unscheduled[0]?.reason).toContain('response-time evidence');
    }
  });

  it('blocks unknown or conditional simultaneous policies and unknown author limits', () => {
    const conditional = opportunity('conditional', 0, 'conditional');
    const conditionalResult = scheduleSubmissions(
      input([conditional], evidenceFor('conditional', 0, 'conditional')),
    );
    expect(conditionalResult.ok && conditionalResult.value.scheduled).toHaveLength(0);
    const unknownLimit = input([opportunity('unknown-limit', 0)], evidenceFor('unknown-limit', 0), {
      simultaneous: null,
    });
    const unknownResult = scheduleSubmissions(unknownLimit);
    expect(unknownResult.ok && unknownResult.value.unscheduled[0]?.reason).toContain(
      'unknown or conditional',
    );
  });

  it('rejects duplicate records and malformed external input', () => {
    const duplicate = opportunity('same', 0);
    expect(scheduleSubmissions(input([duplicate, duplicate], [...evidenceFor('same', 0)])).ok).toBe(
      false,
    );
    const missingEvidence = scheduleSubmissions(input([opportunity('bad', 0)], []));
    expect(missingEvidence.ok).toBe(true);
    if (missingEvidence.ok) expect(missingEvidence.value.scheduled).toHaveLength(0);
  });

  it('returns an empty schedule for an empty catalog', () => {
    const result = scheduleSubmissions(input([], []));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.scheduled).toEqual([]);
  });

  it('schedules a free submission at an exhausted zero budget', () => {
    const result = scheduleSubmissions(
      input([opportunity('free', 0)], evidenceFor('free', 0), { budget: 0 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.scheduled).toHaveLength(1);
      expect(result.value.budgetUsed).toBe(0);
      expect(result.value.budgetRemaining).toBe(0);
    }
  });

  it('does not schedule when a verified submission window is already closed', () => {
    const closed = opportunity('closed', 0, 'allowed', '2026-11-30T23:00:00Z');
    const ev = evidenceFor('closed', 0, 'allowed', undefined, '2026-11-30T23:00:00Z');
    const result = scheduleSubmissions(input([closed], ev));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.unscheduled[0]?.reason).toContain('deadline has passed');
  });

  it('blocks out-of-range and unknown work word counts conservatively', () => {
    const limited = {
      ...opportunity('limited', 0),
      wordCount: { kind: 'known', min: 1500, max: 3000 },
    };
    const ev = [...evidenceFor('limited', 0)];
    const below = scheduleSubmissions(input([limited], ev));
    expect(below.ok && below.value.unscheduled[0]?.reason).toContain('violates');

    const unknownWork = input([opportunity('unknown-words', 0)], evidenceFor('unknown-words', 0));
    const withUnknownCount = { ...unknownWork, work: { ...unknownWork.work, wordCount: null } };
    const unknown = scheduleSubmissions(withUnknownCount);
    expect(unknown.ok && unknown.value.unscheduled[0]?.reason).toContain('word count is unknown');
  });

  it('rejects stale source evidence conservatively', () => {
    const ev = evidenceFor('stale', 0).map((record) => ({
      ...record,
      verifiedAt: '2026-10-01T00:00:00Z',
    }));
    const result = scheduleSubmissions(input([opportunity('stale', 0)], ev));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.scheduled).toHaveLength(0);
  });

  it('schedules an unknown closing time only at the supplied asOf with an explicit assumption', () => {
    const unknown = { ...opportunity('unknown-close', 0), deadline: { kind: 'unknown' } };
    const ev = evidenceFor('unknown-close', 0).filter((record) => record.field !== 'deadline');
    const result = scheduleSubmissions(input([unknown], ev));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Date.parse(result.value.scheduled[0]?.plannedAt ?? '')).toBe(Date.parse(AS_OF));
      expect(result.value.scheduled[0]?.assumptions.join(' ')).toContain('Closing time is unknown');
    }
  });

  it('property-checks sequential submission spacing for generated response windows', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 90 }), (days) => {
        const records = [
          opportunity('first', 0, 'disallowed'),
          opportunity('second', 0, 'disallowed'),
        ];
        const ev = [
          ...evidenceFor('first', 0, 'disallowed', days),
          ...evidenceFor('second', 0, 'disallowed', days),
        ];
        const result = scheduleSubmissions(input(records, ev, { simultaneous: false }));
        if (!result.ok) return false;
        if (result.value.scheduled.length < 2) return true;
        const first = result.value.scheduled[0];
        const second = result.value.scheduled[1];
        return (
          first !== undefined &&
          second !== undefined &&
          Date.parse(second.plannedAt) - Date.parse(first.plannedAt) >= days * 86_400_000
        );
      }),
    );
  });

  it('maintains the budget invariant for generated fee and budget boundaries', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 25 }), { minLength: 0, maxLength: 8 }),
        fc.integer({ min: 0, max: 100 }),
        (fees, budget) => {
          const opportunities = fees.map((fee, index) => opportunity(`item-${index}`, fee));
          const evidence = fees.flatMap((fee, index) => evidenceFor(`item-${index}`, fee));
          const result = scheduleSubmissions(input(opportunities, evidence, { budget }));
          return (
            result.ok && result.value.budgetUsed <= budget && result.value.budgetRemaining >= 0
          );
        },
      ),
    );
  });
});
