/**
 * Deterministic exporters for WaveHunter's Catalog Rights Comparison Matrix:
 * - Formula-safe CSV (`escapeCsvCell`)
 * - Versioned JSON (`wavehunter-rights-matrix/v1`)
 * - Bilingual Markdown (`en` / `zh-CN`)
 *
 * PRIVACY INVARIANT: Strictly public catalog rules (`manuscriptTextIncluded: false`).
 */

import type { Opportunity } from '../domain/opportunity';
import { assertNoManuscriptInExport, escapeCsvCell } from '../export/dossierExporter';
import type { Locale } from '../i18n/types';
import { analyzeOpportunityRights, buildRightsComparisonMatrix } from './analyzer';
import type { RightsComparisonRow, RightsRiskReport } from './types';

export const RIGHTS_MATRIX_SCHEMA = 'wavehunter-rights-matrix/v1' as const;

export interface RightsMatrixExportPackage {
  readonly schema: typeof RIGHTS_MATRIX_SCHEMA;
  readonly exportedAt: string;
  readonly manuscriptTextIncluded: false;
  readonly totalOpportunities: number;
  readonly summaryCounts: {
    readonly authorFriendly: number;
    readonly standardCaution: number;
    readonly highCaution: number;
    readonly unknownUnverified: number;
  };
  readonly rows: readonly RightsComparisonRow[];
  readonly detailedReports: readonly RightsRiskReport[];
}

export function buildRightsMatrixExportPackage(
  opportunities: readonly Opportunity[],
  exportedAtIso: string,
): RightsMatrixExportPackage {
  const rows = buildRightsComparisonMatrix(opportunities);
  const detailedReports = opportunities.map((o) => analyzeOpportunityRights(o));

  let authorFriendly = 0;
  let standardCaution = 0;
  let highCaution = 0;
  let unknownUnverified = 0;

  for (const r of rows) {
    if (r.overallRisk === 'author_friendly') authorFriendly += 1;
    else if (r.overallRisk === 'standard_caution') standardCaution += 1;
    else if (r.overallRisk === 'high_caution') highCaution += 1;
    else unknownUnverified += 1;
  }

  const pkg: RightsMatrixExportPackage = {
    schema: RIGHTS_MATRIX_SCHEMA,
    exportedAt: exportedAtIso,
    manuscriptTextIncluded: false,
    totalOpportunities: opportunities.length,
    summaryCounts: {
      authorFriendly,
      standardCaution,
      highCaution,
      unknownUnverified,
    },
    rows,
    detailedReports,
  };

  assertNoManuscriptInExport(pkg, 'rightsMatrixExport');
  return pkg;
}

export function exportRightsMatrixToJson(
  opportunities: readonly Opportunity[],
  exportedAtIso: string,
): string {
  const pkg = buildRightsMatrixExportPackage(opportunities, exportedAtIso);
  return JSON.stringify(pkg, null, 2);
}

export function exportRightsMatrixToCsv(opportunities: readonly Opportunity[]): string {
  const rows = buildRightsComparisonMatrix(opportunities);
  const headers = [
    'opportunityId',
    'publisher',
    'title',
    'overallRisk',
    'copyrightRetained',
    'exclusivityPeriodLabel',
    'friendlyCount',
    'cautionCount',
    'redFlagCount',
    'unstatedCount',
  ];

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(
      [
        escapeCsvCell(row.opportunityId),
        escapeCsvCell(row.publisher),
        escapeCsvCell(row.title),
        escapeCsvCell(row.overallRisk),
        escapeCsvCell(row.copyrightRetained),
        escapeCsvCell(row.exclusivityPeriodLabel ?? ''),
        escapeCsvCell(String(row.friendlyCount)),
        escapeCsvCell(String(row.cautionCount)),
        escapeCsvCell(String(row.redFlagCount)),
        escapeCsvCell(String(row.unstatedCount)),
      ].join(','),
    );
  }
  return lines.join('\n');
}

export function exportRightsMatrixToMarkdown(
  opportunities: readonly Opportunity[],
  exportedAtIso: string,
  locale: Locale = 'en',
): string {
  const pkg = buildRightsMatrixExportPackage(opportunities, exportedAtIso);
  const isZh = locale === 'zh-CN';
  const lines: string[] = [];

  lines.push(
    isZh
      ? '# WaveHunter 文学刊物版权风险横向对比报告'
      : '# WaveHunter Literary Rights Risk Comparison Matrix',
  );
  lines.push('');
  lines.push(
    isZh
      ? `- 导出时间：${pkg.exportedAt} | 刊物总数：${pkg.totalOpportunities}`
      : `- Exported at: ${pkg.exportedAt} | Markets: ${pkg.totalOpportunities}`,
  );
  lines.push(
    isZh
      ? `- 分布：作者友好 ${pkg.summaryCounts.authorFriendly} / 需仔细审阅 ${pkg.summaryCounts.standardCaution} / 高度警惕 ${pkg.summaryCounts.highCaution} / 未知 ${pkg.summaryCounts.unknownUnverified}`
      : `- Breakdown: ${pkg.summaryCounts.authorFriendly} author-friendly / ${pkg.summaryCounts.standardCaution} standard caution / ${pkg.summaryCounts.highCaution} high caution / ${pkg.summaryCounts.unknownUnverified} unknown`,
  );
  lines.push('');
  lines.push(
    isZh
      ? '| 出版方 | 风险等级 | 版权归作者 | 独家期 | 友好/提示/红旗 | 未明示 |'
      : '| Publisher | Risk Posture | Copyright Retained | Exclusivity | Friendly/Caution/Red | Unstated |',
  );
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const row of pkg.rows) {
    lines.push(
      `| ${row.publisher} | ${row.overallRisk} | ${row.copyrightRetained} | ${row.exclusivityPeriodLabel ?? '—'} | ${row.friendlyCount}/${row.cautionCount}/${row.redFlagCount} | ${row.unstatedCount} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
