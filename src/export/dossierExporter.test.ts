import { describe, expect, it } from 'vitest';
import { loadRealCatalog, buildRealCheckableEntries } from '../data/realCatalog';
import { evaluateBatchEligibility } from '../batch/batchEvaluator';
import { compareOpportunities } from '../compare/opportunityComparator';
import { auditCatalogIntegrity } from '../audit/catalogAuditor';
import {
  assertNoManuscriptInExport,
  escapeCsvCell,
  exportAuditDossier,
  exportBatchDossier,
  exportComparisonDossier,
} from './dossierExporter';

const AS_OF_DEC_2026 = '2026-12-22T07:34:00Z';

describe('dossierExporter', () => {
  it('exports batch screening results in Markdown, CSV, and JSON with privacy attestation', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const entries = buildRealCheckableEntries(realResult.value.opportunities);
    const batch = evaluateBatchEligibility({
      author: {
        genre: 'fiction',
        language: 'en',
        wordCount: 5000,
        published: false,
        simultaneousSubmissionsAllowed: true,
        maximumFee: { amount: 5, currency: 'USD' },
        aiUse: 'none',
        rightsConstraints: [],
      },
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(batch.ok).toBe(true);
    if (!batch.ok) return;

    const md = exportBatchDossier(batch.value, 'markdown');
    expect(md.manuscriptTextIncluded).toBe(false);
    expect(md.filename).toBe('wavehunter-batch-real_publisher-2026-12-22.md');
    expect(md.content).toContain('20 verified · 3 needs review · 1 stale · 1 disputed');
    expect(md.content).toContain('One Story');

    const csv = exportBatchDossier(batch.value, 'csv');
    expect(csv.filename).toBe('wavehunter-batch-real_publisher-2026-12-22.csv');
    expect(csv.content.split('\n').length).toBeGreaterThanOrEqual(26);
    expect(csv.content).toContain('real-one-story');

    const json = exportBatchDossier(batch.value, 'json');
    const parsed = JSON.parse(json.content) as {
      schema: string;
      manuscriptTextIncluded: boolean;
      opportunities: unknown[];
    };
    expect(parsed.schema).toBe('wavehunter-batch-dossier/v1');
    expect(parsed.manuscriptTextIncluded).toBe(false);
    expect(parsed.opportunities).toHaveLength(25);
  });

  it('exports comparison matrices and catalog audits across all three formats', () => {
    const realResult = loadRealCatalog();
    if (!realResult.ok) return;
    const entries = buildRealCheckableEntries(realResult.value.opportunities);

    const compared = compareOpportunities({
      entries: entries.slice(0, 2),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(compared.ok).toBe(true);
    if (compared.ok) {
      const md = exportComparisonDossier(compared.value, 'markdown');
      expect(md.content).toContain('# WaveHunter Side-by-Side Comparison');
      const csv = exportComparisonDossier(compared.value, 'csv');
      expect(csv.content).toContain('field,has_differences');
      const json = exportComparisonDossier(compared.value, 'json');
      expect(JSON.parse(json.content).schema).toBe('wavehunter-comparison-dossier/v1');
    }

    const audit = auditCatalogIntegrity({
      catalog: realResult.value,
      entries,
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(audit.ok).toBe(true);
    if (audit.ok) {
      const md = exportAuditDossier(audit.value, 'markdown');
      expect(md.content).toContain('20 verified · 3 needs review · 1 stale · 1 disputed');
      const csv = exportAuditDossier(audit.value, 'csv');
      expect(csv.content).toContain('structured_verified_rights');
      const json = exportAuditDossier(audit.value, 'json');
      expect(JSON.parse(json.content).schema).toBe('wavehunter-audit-dossier/v1');
    }
  });

  it('neutralizes CSV formula injection prefixes and escapes commas/quotes', () => {
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-10')).toBe("'-10");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
  });

  it('recursively blocks forbidden manuscript body keys before serialization', () => {
    expect(() =>
      assertNoManuscriptInExport({
        nested: [{ manuscriptText: 'Private story text' }],
      }),
    ).toThrow(/Privacy violation/);

    expect(() =>
      assertNoManuscriptInExport({
        ok: true,
        metadata: { wordCount: 4200, genre: 'fiction' },
      }),
    ).not.toThrow();
  });
});
