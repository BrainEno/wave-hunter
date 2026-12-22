import { describe, expect, it } from 'vitest';
import {
  exportTrackerToCsv,
  exportTrackerToJson,
  exportTrackerToMarkdown,
  importTrackerFromJson,
} from './storage';
import { TRACKER_EXPORT_SCHEMA, TRACKER_STORAGE_VERSION, type TrackerState } from './types';
import {
  recoverTrackerStateFromStorage,
  validateSubmissionRecord,
  validateTrackedWork,
} from './validation';

function sampleState(): TrackerState {
  return {
    works: [
      {
        id: 'w-1',
        title: '=HYPERLINK("http://evil.example","Click")',
        genre: 'fiction',
        wordCount: 2400,
        language: 'en',
        previouslyPublished: false,
        aiDisclosure: 'none',
        notes: '+SUM(A1:A2)',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ],
    submissions: [
      {
        id: 's-1',
        workId: 'w-1',
        opportunityId: 'opp-1',
        publisherName: '@FormulaPress',
        opportunityTitle: '-MaliciousTitle',
        officialUrl: 'https://example.org/submit',
        status: 'submitted',
        submittedAt: '2026-11-10',
        expectedResponseDays: 60,
        feePaidAmount: 3.5,
        feePaidCurrency: 'USD',
        createdAt: '2026-11-10T00:00:00Z',
        updatedAt: '2026-11-10T00:00:00Z',
      },
    ],
  };
}

describe('Tracker Storage, Recovery & CSV Formula-Injection Safety', () => {
  it('neutralizes spreadsheet formula-injection prefixes in CSV exports', () => {
    const csv = exportTrackerToCsv(sampleState());
    // Leading =, +, -, @ cells must be prefixed/escaped so Excel/Sheets cannot execute them
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/);
    expect(csv).not.toMatch(/(^|,)@FormulaPress/);
    expect(csv).not.toMatch(/(^|,)-MaliciousTitle/);
  });

  it('round-trips JSON backups cleanly and rejects tampered manuscript keys fail-closed', () => {
    const json = exportTrackerToJson(sampleState(), '2026-12-23T02:00:00Z');
    const imported = importTrackerFromJson(json);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.state.works).toHaveLength(1);
    expect(imported.state.submissions).toHaveLength(1);

    const poisoned = JSON.stringify({
      schema: TRACKER_EXPORT_SCHEMA,
      exportedAt: '2026-12-23T02:00:00Z',
      manuscriptTextIncluded: false,
      works: [
        {
          ...sampleState().works[0],
          manuscriptText: 'This must never be allowed in backup files.',
        },
      ],
      submissions: [],
    });
    const rejected = importTrackerFromJson(poisoned);
    expect(rejected.ok).toBe(false);
  });

  it('recovers valid sibling records while skipping corrupt entries and ignores unknown future versions', () => {
    const futureEnvelope = {
      version: 999,
      works: sampleState().works,
      submissions: sampleState().submissions,
    };
    const futureRecovery = recoverTrackerStateFromStorage(futureEnvelope);
    expect(futureRecovery.ignoredUnknownVersion).toBe(true);
    expect(futureRecovery.state.works).toHaveLength(0);

    const mixedEnvelope = {
      version: TRACKER_STORAGE_VERSION,
      works: [
        sampleState().works[0],
        { id: '', title: 'Broken', genre: 'invalid-genre', wordCount: -5 },
      ],
      submissions: [
        sampleState().submissions[0],
        {
          id: 's-orphan',
          workId: 'missing-work',
          opportunityId: 'opp-2',
          publisherName: 'Orphan',
          opportunityTitle: 'Orphan',
          status: 'submitted',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
    };
    const mixedRecovery = recoverTrackerStateFromStorage(mixedEnvelope);
    expect(mixedRecovery.ignoredUnknownVersion).toBe(false);
    expect(mixedRecovery.state.works).toHaveLength(1);
    expect(mixedRecovery.skippedWorks).toBe(1);
    expect(mixedRecovery.state.submissions).toHaveLength(1);
    expect(mixedRecovery.skippedSubmissions).toBe(1);
  });

  it('validates individual work and submission field bounds strictly', () => {
    const badWork = validateTrackedWork({
      id: 'w-bad',
      title: 'Too Long',
      genre: 'fiction',
      wordCount: 999_999,
      language: 'en',
      previouslyPublished: false,
      aiDisclosure: 'none',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    });
    expect(badWork.ok).toBe(false);

    const badFeeSub = validateSubmissionRecord({
      id: 's-bad-fee',
      workId: 'w-1',
      opportunityId: 'opp-1',
      publisherName: 'Press',
      opportunityTitle: 'Issue 1',
      status: 'submitted',
      feePaidAmount: 10, // Missing currency!
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    });
    expect(badFeeSub.ok).toBe(false);

    const md = exportTrackerToMarkdown(sampleState(), '2026-12-23T02:00:00Z');
    expect(md).toContain('@FormulaPress');
    expect(md).toContain('USD 3.50');
  });
});
