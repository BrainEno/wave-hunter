import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { Opportunity } from '../domain/opportunity';
import {
  computeFeeSummaries,
  computeResponseTimeStats,
  computeTrackerAnalytics,
  computeUpcomingDeadlines,
} from './analytics';
import {
  auditAllTrackerConflicts,
  checkCandidateSubmissionSafety,
  computeOverdueQueryAlerts,
  computeWithdrawalObligations,
} from './conflictEngine';
import { exportTrackerToIcs } from './exportIcs';
import {
  exportTrackerToCsv,
  exportTrackerToJson,
  exportTrackerToMarkdown,
  importTrackerFromJson,
} from './storage';
import {
  TRACKER_EXPORT_SCHEMA,
  TRACKER_STORAGE_VERSION,
  type SubmissionRecord,
  type TrackedWork,
  type TrackerState,
} from './types';
import {
  recoverTrackerStateFromStorage,
  validateSubmissionRecord,
  validateTrackedWork,
} from './validation';

function makeWork(overrides: Partial<TrackedWork> = {}): TrackedWork {
  return {
    id: 'work-salt-lantern',
    title: 'The Salt Lantern',
    genre: 'speculative',
    wordCount: 4200,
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
    id: 'sub-1',
    workId: 'work-salt-lantern',
    opportunityId: 'real-one-story',
    publisherName: 'One Story',
    opportunityTitle: 'One Story — Literary Short Fiction',
    officialUrl: 'https://www.one-story.com/submissions/',
    status: 'submitted',
    submittedAt: '2026-10-10',
    expectedResponseDays: 60,
    feePaidAmount: 0,
    feePaidCurrency: 'USD',
    createdAt: '2026-10-10T00:00:00Z',
    updatedAt: '2026-10-10T00:00:00Z',
    ...overrides,
  };
}

function getRealOppsMap(): Map<string, Opportunity> {
  const loaded = loadRealCatalog();
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('realCatalog failed to load');
  return new Map(loaded.value.opportunities.map((o) => [o.id, o]));
}

describe('Tracker validation & fail-closed privacy guards', () => {
  it('validates a well-formed metadata-only TrackedWork and rejects manuscript fields', () => {
    const valid = validateTrackedWork(makeWork());
    expect(valid.ok).toBe(true);

    const leaked = validateTrackedWork({
      ...makeWork(),
      manuscriptText: 'Once upon a time in a foggy harbor...',
    });
    expect(leaked.ok).toBe(false);
    if (!leaked.ok) {
      expect(leaked.errors.join(' ')).toContain('Privacy violation');
    }

    const badWords = validateTrackedWork({ ...makeWork(), wordCount: -5 });
    expect(badWords.ok).toBe(false);
  });

  it('validates SubmissionRecord currency/fee invariants and workId referential integrity', () => {
    const knownWorks = new Set(['work-salt-lantern']);
    expect(validateSubmissionRecord(makeSub(), knownWorks).ok).toBe(true);

    const orphan = validateSubmissionRecord(makeSub({ workId: 'missing-work' }), knownWorks);
    expect(orphan.ok).toBe(false);

    const missingCurrency = validateSubmissionRecord(
      { ...makeSub(), feePaidAmount: 15, feePaidCurrency: undefined },
      knownWorks,
    );
    expect(missingCurrency.ok).toBe(false);

    const badUrl = validateSubmissionRecord(
      makeSub({ officialUrl: 'javascript:alert(1)' }),
      knownWorks,
    );
    expect(badUrl.ok).toBe(false);
  });

  it('recovers valid localStorage entries while skipping corrupt ones and ignoring unknown future versions', () => {
    const envelope = {
      version: TRACKER_STORAGE_VERSION,
      works: [
        makeWork(),
        { id: 'bad-work', title: '' }, // invalid
      ],
      submissions: [
        makeSub(),
        { id: 'bad-sub', workId: 'work-salt-lantern', status: 'not_a_status' }, // invalid
        makeSub({ id: 'orphan-sub', workId: 'does-not-exist' }), // orphan
      ],
    };

    const recovered = recoverTrackerStateFromStorage(envelope);
    expect(recovered.ignoredUnknownVersion).toBe(false);
    expect(recovered.state.works).toHaveLength(1);
    expect(recovered.state.submissions).toHaveLength(1);
    expect(recovered.skippedWorks).toBe(1);
    expect(recovered.skippedSubmissions).toBe(2);

    const future = recoverTrackerStateFromStorage({
      version: 99,
      works: [makeWork()],
      submissions: [makeSub()],
    });
    expect(future.ignoredUnknownVersion).toBe(true);
    expect(future.state.works).toHaveLength(0);
    expect(future.state.submissions).toHaveLength(0);
  });

  it('round-trips JSON backup and produces formula-safe CSV and Markdown', () => {
    const state: TrackerState = {
      works: [makeWork({ title: '=HYPERLINK("http://evil")' })],
      submissions: [makeSub({ notes: '+cmd|calc' })],
    };
    const json = exportTrackerToJson(state, '2026-12-23T02:00:00Z');
    expect(json).toContain(TRACKER_EXPORT_SCHEMA);
    const imported = importTrackerFromJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.works).toHaveLength(1);
      expect(imported.state.submissions).toHaveLength(1);
    }

    const csv = exportTrackerToCsv(state);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+cmd|calc");

    const md = exportTrackerToMarkdown(state, '2026-12-23T02:00:00Z');
    expect(md).toContain('Manuscript text included: false');
    expect(md).toContain('One Story');
  });
});

describe('Tracker conflict engine', () => {
  it('blocks simultaneous submission when either target or active market disallows it', () => {
    const opps = getRealOppsMap();
    const disallowedOpp = Array.from(opps.values()).find(
      (o) => o.simultaneousSubmissions === 'disallowed',
    );
    const allowedOpp = Array.from(opps.values()).find(
      (o) => o.simultaneousSubmissions === 'allowed',
    );
    expect(disallowedOpp).toBeDefined();
    expect(allowedOpp).toBeDefined();
    if (!disallowedOpp || !allowedOpp) return;

    // Case A: active at allowed market -> candidate is disallowed
    const stateA: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 'sub-allowed',
          opportunityId: allowedOpp.id,
          publisherName: allowedOpp.publisher,
          opportunityTitle: allowedOpp.title,
          status: 'submitted',
        }),
      ],
    };
    const checkA = checkCandidateSubmissionSafety(
      stateA,
      'work-salt-lantern',
      disallowedOpp,
      opps,
      '2026-12-23T00:00:00Z',
    );
    expect(checkA.canSubmitSafely).toBe(false);
    expect(checkA.conflicts.some((c) => c.kind === 'simultaneous_prohibited_by_target')).toBe(true);

    // Case B: active at disallowed market -> candidate is allowed (still blocked by active market!)
    const stateB: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 'sub-disallowed',
          opportunityId: disallowedOpp.id,
          publisherName: disallowedOpp.publisher,
          opportunityTitle: disallowedOpp.title,
          status: 'under_review',
        }),
      ],
    };
    const checkB = checkCandidateSubmissionSafety(
      stateB,
      'work-salt-lantern',
      allowedOpp,
      opps,
      '2026-12-23T00:00:00Z',
    );
    expect(checkB.canSubmitSafely).toBe(false);
    expect(
      checkB.conflicts.some((c) => c.kind === 'simultaneous_prohibited_by_active_market'),
    ).toBe(true);
  });

  it('detects withdrawal obligations after acceptance and active rights exclusivity windows', () => {
    const opps = getRealOppsMap();
    const noReprintOpp = Array.from(opps.values()).find(
      (o) => o.previouslyPublished.kind === 'known' && o.previouslyPublished.value === false,
    );
    expect(noReprintOpp).toBeDefined();
    if (!noReprintOpp) return;

    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 'sub-accepted',
          opportunityId: 'real-one-story',
          publisherName: 'One Story',
          status: 'accepted',
          decidedAt: '2026-12-01',
          rightsExclusivityUntil: '2027-06-01',
        }),
        makeSub({
          id: 'sub-still-out',
          opportunityId: 'real-agni-magazine',
          publisherName: 'AGNI',
          status: 'under_review',
          submittedAt: '2026-10-15',
        }),
      ],
    };

    const obligations = computeWithdrawalObligations(state);
    expect(obligations).toHaveLength(1);
    expect(obligations[0]!.pendingSubmissionsToWithdraw).toHaveLength(1);
    expect(obligations[0]!.pendingSubmissionsToWithdraw[0]!.publisherName).toBe('AGNI');

    const safety = checkCandidateSubmissionSafety(
      state,
      'work-salt-lantern',
      noReprintOpp,
      opps,
      '2026-12-23T00:00:00Z',
    );
    expect(safety.canSubmitSafely).toBe(false);
    expect(safety.conflicts.some((c) => c.kind === 'reprint_disallowed_after_acceptance')).toBe(
      true,
    );
    expect(safety.conflicts.some((c) => c.kind === 'rights_exclusivity_window_active')).toBe(true);
  });

  it('flags overdue submissions past expected response window', () => {
    const opps = getRealOppsMap();
    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 'sub-overdue',
          status: 'submitted',
          submittedAt: '2026-08-01',
          expectedResponseDays: 60,
        }),
      ],
    };
    const alerts = computeOverdueQueryAlerts(state, '2026-12-23T00:00:00Z');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.daysElapsed).toBeGreaterThan(140);
    expect(alerts[0]!.overdueByDays).toBeGreaterThan(80);

    const allConflicts = auditAllTrackerConflicts(state, opps, '2026-12-23T00:00:00Z');
    expect(allConflicts.some((c) => c.kind === 'overdue_response_query_eligible')).toBe(true);
  });
});

describe('Tracker analytics & RFC 5545 iCalendar (.ics) export', () => {
  it('computes accurate fee summaries, response-time stats, and acceptance rate', () => {
    const opps = getRealOppsMap();
    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        makeSub({
          id: 's1',
          status: 'rejected',
          submittedAt: '2026-09-01',
          decidedAt: '2026-09-21', // 20 days
          feePaidAmount: 3,
          feePaidCurrency: 'USD',
        }),
        makeSub({
          id: 's2',
          status: 'accepted',
          submittedAt: '2026-09-01',
          decidedAt: '2026-10-11', // 40 days
          feePaidAmount: 0,
          feePaidCurrency: 'USD',
        }),
        makeSub({
          id: 's3',
          status: 'rejected',
          submittedAt: '2026-09-01',
          decidedAt: '2026-11-30', // 90 days
          feePaidAmount: 5,
          feePaidCurrency: 'GBP',
        }),
      ],
    };

    const fees = computeFeeSummaries(state);
    expect(fees.find((f) => f.currency === 'USD')?.totalPaid).toBe(3);
    expect(fees.find((f) => f.currency === 'GBP')?.totalPaid).toBe(5);

    const rt = computeResponseTimeStats(state);
    expect(rt.sampleSize).toBe(3);
    expect(rt.minDays).toBe(20);
    expect(rt.medianDays).toBe(40);
    expect(rt.maxDays).toBe(90);
    expect(rt.meanDays).toBe(50);

    const analytics = computeTrackerAnalytics(state, opps, '2026-12-23T00:00:00Z');
    expect(analytics.acceptanceRatePercent).toBe(33.3);
    expect(analytics.statusCounts.accepted).toBe(1);
    expect(analytics.statusCounts.rejected).toBe(2);
  });

  it('computes upcoming deadlines and emits valid RFC 5545 VCALENDAR events', () => {
    const opps = getRealOppsMap();
    const knownDeadlineOpp = Array.from(opps.values()).find((o) => o.deadline.kind === 'known');
    expect(knownDeadlineOpp).toBeDefined();
    if (!knownDeadlineOpp || knownDeadlineOpp.deadline.kind !== 'known') return;

    const tenDaysBefore = new Date(
      Date.parse(knownDeadlineOpp.deadline.at) - 10 * 86_400_000,
    ).toISOString();

    const state: TrackerState = {
      works: [makeWork()],
      submissions: [
        {
          id: 'sub-planned',
          workId: 'work-1',
          opportunityId: knownDeadlineOpp.id,
          publisherName: knownDeadlineOpp.publisher,
          opportunityTitle: knownDeadlineOpp.title,
          status: 'planned',
          createdAt: '2026-11-01T00:00:00Z',
          updatedAt: '2026-11-01T00:00:00Z',
        },
        makeSub({
          id: 'sub-active',
          status: 'submitted',
          submittedAt: '2026-11-01',
          expectedResponseDays: 60,
        }),
        makeSub({
          id: 'sub-accepted',
          status: 'accepted',
          decidedAt: '2026-12-01',
          rightsExclusivityUntil: '2027-06-01',
        }),
      ],
    };

    const upcoming = computeUpcomingDeadlines(state, opps, tenDaysBefore, 30);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]!.daysRemaining).toBe(10);

    const ics = exportTrackerToIcs(state, opps, '2026-12-23T02:00:00Z');
    expect(ics.eventCount).toBe(3);
    expect(ics.manuscriptTextIncluded).toBe(false);
    expect(ics.content).toContain('BEGIN:VCALENDAR');
    expect(ics.content).toContain('END:VCALENDAR');
    expect(ics.content).toContain('[Deadline]');
    expect(ics.content).toContain('[Status Query Eligible]');
    expect(ics.content).toContain('[Rights Reversion]');
  });
});
