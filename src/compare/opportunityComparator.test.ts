import { describe, expect, it } from 'vitest';
import { loadRealCatalog, buildRealCheckableEntries } from '../data/realCatalog';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import {
  compareOpportunities,
  MAX_COMPARE_ITEMS,
  MIN_COMPARE_ITEMS,
} from './opportunityComparator';

const AS_OF_DEC_2026 = '2026-12-22T07:34:00Z';

describe('compareOpportunities', () => {
  it('compares 2 to 4 real publisher opportunities and highlights differences and warnings', () => {
    const realResult = loadRealCatalog();
    expect(realResult.ok).toBe(true);
    if (!realResult.ok) return;

    const allEntries = buildRealCheckableEntries(realResult.value.opportunities);
    const selected = allEntries.filter((e) =>
      ['real-one-story', 'real-smokelong-quarterly', 'real-electric-literature'].includes(
        e.opportunity.id,
      ),
    );
    expect(selected).toHaveLength(3);

    const compared = compareOpportunities({
      entries: selected,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
      author: {
        genre: 'fiction',
        language: 'en',
        wordCount: 5000,
        published: false,
        simultaneousSubmissionsAllowed: true,
        maximumFee: { amount: 5, currency: 'USD' },
        aiUse: 'none',
        rightsConstraints: ['first-serial'],
      },
    });

    expect(compared.ok).toBe(true);
    if (!compared.ok) return;

    expect(compared.value.catalogKind).toBe('real_publisher');
    expect(compared.value.columns).toHaveLength(3);
    expect(compared.value.differingRowCount).toBeGreaterThan(0);

    const eligibilityRow = compared.value.rows.find((r) => r.fieldId === 'eligibility');
    expect(eligibilityRow).toBeDefined();

    const wordCountRow = compared.value.rows.find((r) => r.fieldId === 'wordCount');
    const elWordCell = wordCountRow?.cells.find(
      (c) => c.opportunityId === 'real-electric-literature',
    );
    expect(elWordCell?.displayValue).toContain('disputed');
    expect(elWordCell?.isUnknownOrUncertain).toBe(true);

    const feeRow = compared.value.rows.find((r) => r.fieldId === 'fee');
    const smokeFeeCell = feeRow?.cells.find((c) => c.opportunityId === 'real-smokelong-quarterly');
    expect(smokeFeeCell?.isUnknownOrUncertain).toBe(true);
    expect(smokeFeeCell?.displayValue.toLowerCase()).toContain('unknown');

    const rightsRow = compared.value.rows.find((r) => r.fieldId === 'rights');
    const oneStoryRights = rightsRow?.cells.find((c) => c.opportunityId === 'real-one-story');
    expect(oneStoryRights?.displayValue).toContain('Normalized:');
    expect(oneStoryRights?.isUnknownOrUncertain).toBe(false);
  });

  it('rejects fewer than 2 items, more than 4 items, duplicate IDs, and mixed real + synthetic sources', () => {
    const realResult = loadRealCatalog();
    const demoResult = loadDemoCatalog();
    if (!realResult.ok || !demoResult.ok) return;

    const realEntries = buildRealCheckableEntries(realResult.value.opportunities);
    const demoEntries = buildDemoCheckableEntries(demoResult.value.opportunities);

    const tooFew = compareOpportunities({
      entries: realEntries.slice(0, MIN_COMPARE_ITEMS - 1),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(tooFew.ok).toBe(false);

    const tooMany = compareOpportunities({
      entries: realEntries.slice(0, MAX_COMPARE_ITEMS + 1),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(tooMany.ok).toBe(false);

    const duplicate = compareOpportunities({
      entries: [realEntries[0]!, realEntries[0]!],
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(duplicate.ok).toBe(false);

    const mixed = compareOpportunities({
      entries: [realEntries[0]!, demoEntries[0]!],
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(mixed.ok).toBe(false);
    if (!mixed.ok) {
      expect(mixed.errors.some((e) => e.message.toLowerCase().includes('synthetic'))).toBe(true);
    }
  });

  it('surfaces explicit needs_review warnings on compared columns', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const allEntries = buildRealCheckableEntries(realResult.value.opportunities);
    const pair = allEntries.filter((e) =>
      ['real-one-story', 'real-waxwing-literary-journal'].includes(e.opportunity.id),
    );
    const result = compareOpportunities({
      entries: pair,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const waxwingCol = result.value.columns.find(
      (c) => c.opportunityId === 'real-waxwing-literary-journal',
    );
    expect(waxwingCol?.warnings.some((w) => w.includes('needs_review'))).toBe(true);
  });
});
