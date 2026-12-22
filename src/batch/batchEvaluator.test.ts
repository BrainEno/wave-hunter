import { describe, expect, it } from 'vitest';
import { loadRealCatalog, buildRealCheckableEntries } from '../data/realCatalog';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import type { AuthorWorkAttributes } from '../eligibility/engine';
import { evaluateBatchEligibility } from './batchEvaluator';

const AS_OF_DEC_2026 = '2026-12-22T07:34:00Z';

function makeAuthor(overrides: Partial<AuthorWorkAttributes> = {}): AuthorWorkAttributes {
  return {
    genre: 'fiction',
    language: 'en',
    wordCount: 4500,
    published: false,
    simultaneousSubmissionsAllowed: true,
    maximumFee: { amount: 5, currency: 'USD' },
    aiUse: 'none',
    rightsConstraints: [],
    ...overrides,
  };
}

describe('evaluateBatchEligibility', () => {
  it('evaluates all 25 real publisher records deterministically with accurate verification counts', () => {
    const realResult = loadRealCatalog();
    expect(realResult.ok).toBe(true);
    if (!realResult.ok) return;

    const entries = buildRealCheckableEntries(realResult.value.opportunities);
    const batch = evaluateBatchEligibility({
      author: makeAuthor(),
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });

    expect(batch.ok).toBe(true);
    if (!batch.ok) return;

    expect(batch.value.catalogKind).toBe('real_publisher');
    expect(batch.value.summary.totalEntries).toBe(25);
    expect(batch.value.summary.filteredEntries).toBe(25);
    expect(batch.value.summary.verifiedCount).toBe(20);
    expect(batch.value.summary.needsReviewCount).toBe(3);
    expect(batch.value.summary.staleCount).toBe(1);
    expect(batch.value.summary.disputedCount).toBe(1);
    expect(
      batch.value.summary.eligibleCount +
        batch.value.summary.needsManualVerificationCount +
        batch.value.summary.ineligibleCount,
    ).toBe(25);
  });

  it('strictly refuses to mix real publisher records with synthetic demo fixtures', () => {
    const realResult = loadRealCatalog();
    const demoResult = loadDemoCatalog();
    expect(realResult.ok && demoResult.ok).toBe(true);
    if (!realResult.ok || !demoResult.ok) return;

    const realEntry = buildRealCheckableEntries(realResult.value.opportunities)[0];
    const demoEntry = buildDemoCheckableEntries(demoResult.value.opportunities)[0];
    expect(realEntry && demoEntry).toBeDefined();
    if (realEntry === undefined || demoEntry === undefined) return;

    const mixed = evaluateBatchEligibility({
      author: makeAuthor(),
      entries: [realEntry, demoEntry],
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });

    expect(mixed.ok).toBe(false);
    if (!mixed.ok) {
      expect(mixed.errors.some((e) => e.message.toLowerCase().includes('cannot be mixed'))).toBe(
        true,
      );
    }
  });

  it('rejects empty entry arrays and duplicate opportunity IDs', () => {
    const empty = evaluateBatchEligibility({
      author: makeAuthor(),
      entries: [],
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(empty.ok).toBe(false);

    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const first = buildRealCheckableEntries(realResult.value.opportunities)[0];
    if (first === undefined) return;

    const dup = evaluateBatchEligibility({
      author: makeAuthor(),
      entries: [first, first],
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.errors.some((e) => e.message.toLowerCase().includes('duplicate'))).toBe(true);
    }
  });

  it('ranks eligible before needs-manual-verification before ineligible on synthetic fixtures', () => {
    const demoResult = loadDemoCatalog();
    expect(demoResult.ok).toBe(true);
    if (!demoResult.ok) return;

    const entries = buildDemoCheckableEntries(demoResult.value.opportunities);
    const batch = evaluateBatchEligibility({
      author: makeAuthor({
        genre: 'fiction',
        wordCount: 2000,
        maximumFee: { amount: 20, currency: 'USD' },
      }),
      entries,
      asOf: '2026-12-20T12:00:00Z',
      maxEvidenceAgeDays: 90,
    });

    expect(batch.ok).toBe(true);
    if (!batch.ok) return;

    expect(batch.value.catalogKind).toBe('synthetic_demo');
    const order = batch.value.items.map((item) => item.report.decision);
    const rank = (d: string) => (d === 'eligible' ? 0 : d === 'needs-manual-verification' ? 1 : 2);
    for (let i = 1; i < order.length; i += 1) {
      expect(rank(order[i] ?? '')).toBeGreaterThanOrEqual(rank(order[i - 1] ?? ''));
    }
  });

  it('applies decision, zero-fee, verified-only, status, and search filters accurately', () => {
    const realResult = loadRealCatalog();
    expect(realResult.ok).toBe(true);
    if (!realResult.ok) return;

    const entries = buildRealCheckableEntries(realResult.value.opportunities);
    const filtered = evaluateBatchEligibility({
      author: makeAuthor({ genre: 'fiction', wordCount: 5000 }),
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
      filters: {
        zeroFeeOnly: true,
        verifiedOnly: true,
        status: 'open',
      },
    });

    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;

    expect(filtered.value.items.length).toBeGreaterThan(0);
    for (const item of filtered.value.items) {
      expect(item.opportunity.verificationStatus).toBe('verified');
      expect(item.opportunity.status).toBe('open');
      expect(item.opportunity.fee).toEqual({ kind: 'known', amount: 0, currency: 'USD' });
    }

    const bySearch = evaluateBatchEligibility({
      author: makeAuthor({ genre: 'fiction', wordCount: 5000 }),
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
      filters: { search: 'One Story' },
    });
    expect(bySearch.ok).toBe(true);
    if (bySearch.ok) {
      expect(bySearch.value.items.map((i) => i.opportunity.id)).toEqual(['real-one-story']);
    }
  });

  it('keeps needs_review and stale records fail-closed as needs-manual-verification in batch runs', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;

    const entries = buildRealCheckableEntries(realResult.value.opportunities);
    const batch = evaluateBatchEligibility({
      author: makeAuthor({
        genre: 'fiction',
        wordCount: 3000,
        rightsConstraints: ['first-serial'],
      }),
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });

    expect(batch.ok).toBe(true);
    if (!batch.ok) return;

    for (const id of [
      'real-shoreline-of-infinity',
      'real-the-sun-magazine',
      'real-waxwing-literary-journal',
      'real-beneath-ceaseless-skies',
    ]) {
      const found = batch.value.items.find((item) => item.opportunity.id === id);
      expect(found).toBeDefined();
      expect(found?.report.decision).toBe('needs-manual-verification');
      expect(found?.failCount).toBe(0);
      expect(found?.passCount).toBe(0);
      expect((found?.unknownCount ?? 0) > 0).toBe(true);
    }

    expect(batch.value.ruleHistogram.length).toBeGreaterThan(0);
  });
});
