import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from './demoCatalog';
import { buildDemoCheckableEntries, loadFictionalNodeEntries } from './demoEvidence';
import { evaluateEligibility } from '../eligibility/engine';

describe('synthetic demo evidence adapter', () => {
  it('loads all three fictional publisher nodes with .invalid evidence URLs', () => {
    const entries = loadFictionalNodeEntries();
    expect(entries).toHaveLength(3);
    for (const entry of entries) {
      expect(entry.sourceKind).toBe('publisher_node_demo');
      expect(entry.eligibilityEvidence.length).toBeGreaterThan(0);
      for (const evidence of entry.eligibilityEvidence) {
        expect(new URL(evidence.sourceUrl).hostname.endsWith('.invalid')).toBe(true);
        expect(evidence.excerpt).toContain('SYNTHETIC TEST FIXTURE ONLY');
      }
    }
  });

  it('maps stale and disputed catalog records honestly without turning them into verified pass/fail', () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const entries = buildDemoCheckableEntries(catalog.value.opportunities);
    expect(entries.length).toBe(3 + catalog.value.opportunities.length);

    const disputed = entries.find((entry) => entry.opportunity.id === 'demo-008');
    expect(disputed).toBeDefined();
    expect(disputed?.eligibilityEvidence.every((ev) => ev.verificationStatus === 'disputed')).toBe(
      true,
    );

    const stale = entries.find((entry) => entry.opportunity.id === 'demo-004');
    expect(stale).toBeDefined();
    expect(stale?.eligibilityEvidence.every((ev) => ev.verificationStatus === 'stale')).toBe(true);

    if (stale !== undefined) {
      const evaluated = evaluateEligibility({
        opportunity: stale.opportunity,
        evidence: stale.eligibilityEvidence,
        asOf: '2026-12-21T00:00:00Z',
        maxEvidenceAgeDays: 90,
        author: {
          genre: 'fiction',
          language: 'en',
          wordCount: 3000,
          published: true,
          simultaneousSubmissionsAllowed: true,
          maximumFee: { amount: 10, currency: 'USD' },
          aiUse: 'none',
          rightsConstraints: [],
        },
      });
      expect(evaluated.ok).toBe(true);
      if (evaluated.ok) {
        expect(evaluated.value.decision).toBe('needs-manual-verification');
        expect(evaluated.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
      }
    }
  });
});
