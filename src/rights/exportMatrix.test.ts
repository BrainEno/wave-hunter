import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import {
  buildRightsMatrixExportPackage,
  exportRightsMatrixToCsv,
  exportRightsMatrixToJson,
  exportRightsMatrixToMarkdown,
  RIGHTS_MATRIX_SCHEMA,
} from './exportMatrix';

describe('Catalog Rights Matrix Exporters', () => {
  it('builds a valid rights matrix package with zero manuscript text', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const pkg = buildRightsMatrixExportPackage(res.value.opportunities, '2026-12-23T02:00:00Z');
    expect(pkg.schema).toBe(RIGHTS_MATRIX_SCHEMA);
    expect(pkg.manuscriptTextIncluded).toBe(false);
    expect(pkg.totalOpportunities).toBe(res.value.opportunities.length);
    expect(pkg.rows.length).toBe(res.value.opportunities.length);
    expect(
      pkg.summaryCounts.authorFriendly +
        pkg.summaryCounts.standardCaution +
        pkg.summaryCounts.highCaution +
        pkg.summaryCounts.unknownUnverified,
    ).toBe(pkg.totalOpportunities);
  });

  it('exports formula-safe CSV, JSON, and bilingual Markdown', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const csv = exportRightsMatrixToCsv(res.value.opportunities);
    const csvLines = csv.split('\n');
    expect(csvLines[0]).toContain('opportunityId,publisher,title,overallRisk');
    expect(csvLines.length).toBe(res.value.opportunities.length + 1);

    const json = exportRightsMatrixToJson(res.value.opportunities, '2026-12-23T02:00:00Z');
    const parsed = JSON.parse(json) as { schema: string; manuscriptTextIncluded: boolean };
    expect(parsed.schema).toBe(RIGHTS_MATRIX_SCHEMA);
    expect(parsed.manuscriptTextIncluded).toBe(false);

    const mdEn = exportRightsMatrixToMarkdown(
      res.value.opportunities,
      '2026-12-23T02:00:00Z',
      'en',
    );
    expect(mdEn).toContain('WaveHunter Literary Rights Risk Comparison Matrix');

    const mdZh = exportRightsMatrixToMarkdown(
      res.value.opportunities,
      '2026-12-23T02:00:00Z',
      'zh-CN',
    );
    expect(mdZh).toContain('WaveHunter 文学刊物版权风险横向对比报告');
  });
});
