import { describe, expect, it } from 'vitest';
import { loadRealCatalog, buildRealCheckableEntries } from '../data/realCatalog';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import { auditCatalogIntegrity, auditPastedGuidelinesJson } from './catalogAuditor';

const AS_OF_DEC_2026 = '2026-12-22T07:34:00Z';

describe('auditCatalogIntegrity', () => {
  it('audits the 25 real publisher records with zero integrity errors and exact verification/rights counts', () => {
    const realResult = loadRealCatalog();
    expect(realResult.ok).toBe(true);
    if (!realResult.ok) return;

    const entries = buildRealCheckableEntries(realResult.value.opportunities);
    const audit = auditCatalogIntegrity({
      catalog: realResult.value,
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });

    expect(audit.ok).toBe(true);
    if (!audit.ok) return;

    expect(audit.value.catalogKind).toBe('verified_live');
    expect(audit.value.summary.totalOpportunities).toBe(25);
    expect(audit.value.summary.verifiedCount).toBe(20);
    expect(audit.value.summary.needsReviewCount).toBe(3);
    expect(audit.value.summary.staleCount).toBe(1);
    expect(audit.value.summary.disputedCount).toBe(1);
    expect(audit.value.summary.errorCount).toBe(0);
    expect(audit.value.summary.structuredVerifiedRightsCount).toBe(10);
    expect(audit.value.summary.unstructuredRightsCount).toBe(15);
    expect(audit.value.summary.expiredCount).toBe(1); // Beneath Ceaseless Skies (2023)
  });

  it('detects expiring_soon and expired freshness buckets as time advances', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const entries = buildRealCheckableEntries(realResult.value.opportunities);

    // 80 days after Dec 22, 2026 -> within 14-day expiring_soon window for 90-day limit
    const later = auditCatalogIntegrity({
      catalog: realResult.value,
      entries,
      asOf: '2027-03-12T07:34:00Z',
      maxEvidenceAgeDays: 90,
      expiringSoonWindowDays: 14,
    });
    expect(later.ok).toBe(true);
    if (!later.ok) return;
    expect(later.value.summary.expiringSoonCount).toBe(24);
    expect(later.value.summary.expiredCount).toBe(1);
  });

  it('flags future timestamps as errors when asOf predates evidence retrievedAt', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const entries = buildRealCheckableEntries(realResult.value.opportunities);

    const backInTime = auditCatalogIntegrity({
      catalog: realResult.value,
      entries,
      asOf: '2025-01-01T00:00:00Z',
      maxEvidenceAgeDays: 90,
    });
    expect(backInTime.ok).toBe(true);
    if (!backInTime.ok) return;
    expect(backInTime.value.summary.futureInvalidCount).toBeGreaterThan(0);
    expect(backInTime.value.summary.errorCount).toBeGreaterThan(0);
  });

  it('rejects invalid asOf or negative maxEvidenceAgeDays', () => {
    const demoResult = loadDemoCatalog();
    if (!demoResult.ok) return;
    const entries = buildDemoCheckableEntries(demoResult.value.opportunities);

    const bad = auditCatalogIntegrity({
      catalog: demoResult.value,
      entries,
      asOf: 'not-a-date',
      maxEvidenceAgeDays: -1,
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors).toHaveLength(2);
    }
  });
});

describe('auditPastedGuidelinesJson', () => {
  it('validates a pasted real opportunity or guidelines.json wrapper and returns structured summary', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const sample = realResult.value.opportunities.find(
      (o) => o.id === 'real-waxwing-literary-journal',
    );
    expect(sample).toBeDefined();

    const direct = auditPastedGuidelinesJson(JSON.stringify(sample));
    expect(direct.ok).toBe(true);
    expect(direct.summary?.opportunityId).toBe('real-waxwing-literary-journal');
    expect(direct.summary?.findings.some((f) => f.code === 'needs_review_status')).toBe(true);

    const wrapped = auditPastedGuidelinesJson(JSON.stringify({ opportunity: sample }));
    expect(wrapped.ok).toBe(true);
    expect(wrapped.summary?.publisher).toBe('Waxwing');
  });

  it('fails closed on empty input, malformed JSON, or invalid schema', () => {
    expect(auditPastedGuidelinesJson('').ok).toBe(false);
    expect(auditPastedGuidelinesJson('{not valid json').ok).toBe(false);
    expect(auditPastedGuidelinesJson('[]').ok).toBe(false);
    expect(auditPastedGuidelinesJson(JSON.stringify({ id: 'incomplete' })).ok).toBe(false);
  });
});
