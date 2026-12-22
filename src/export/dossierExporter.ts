/**
 * Local-only Submission Dossier Exporter (Markdown, CSV, JSON).
 *
 * Deterministically serializes batch screening results, side-by-side
 * comparisons, or catalog audit reports into browser-downloadable or
 * copyable text dossiers with official source URLs, verbatim excerpts,
 * verification statuses, and an explicit privacy attestation that manuscript
 * text is never included.
 */

import type { BatchEvaluationResult } from '../batch/batchEvaluator';
import type { ComparisonMatrix } from '../compare/opportunityComparator';
import type { CatalogAuditReport } from '../audit/catalogAuditor';

export type DossierFormat = 'markdown' | 'csv' | 'json';

export interface ExportedDossier {
  readonly format: DossierFormat;
  readonly filename: string;
  readonly mimeType: string;
  readonly content: string;
  readonly manuscriptTextIncluded: false;
  readonly byteLength: number;
}

const FORBIDDEN_MANUSCRIPT_KEYS = new Set([
  'manuscript',
  'manuscripttext',
  'manuscriptbody',
  'storytext',
  'poemtext',
  'bodytext',
  'fulltext',
  'draftcontent',
  'drafttext',
]);

/**
 * Recursively verify that an export payload contains zero manuscript-body keys.
 * Throws a deterministic error if any forbidden key is present.
 */
export function assertNoManuscriptInExport(value: unknown, path = 'root'): void {
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoManuscriptInExport(item, `${path}[${index}]`));
    return;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_MANUSCRIPT_KEYS.has(key.toLowerCase())) {
      throw new Error(
        `Privacy violation: forbidden manuscript key "${key}" detected at ${path}.${key}.`,
      );
    }
    assertNoManuscriptInExport(nested, `${path}.${key}`);
  }
}

/**
 * Escape a CSV cell value and neutralize spreadsheet formula injection
 * (`=`, `+`, `-`, `@`, `\t`, `\r` prefixes).
 */
export function escapeCsvCell(raw: string): string {
  let safe = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (/^[=+\-@\t]/.test(safe)) {
    safe = `'${safe}`;
  }
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeMarkdownCell(raw: string): string {
  return raw.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

function safeDateStamp(iso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  return match?.[1] ?? 'snapshot';
}

function byteSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

function formatFeeSummary(resultItem: BatchEvaluationResult['items'][number]): string {
  const { fee } = resultItem.opportunity;
  if (fee.kind === 'unknown') return 'Unknown';
  return `${fee.currency} ${fee.amount.toFixed(2)}`;
}

/**
 * Export a deterministic batch eligibility screening result to Markdown, CSV,
 * or JSON without any manuscript text.
 */
export function exportBatchDossier(
  result: BatchEvaluationResult,
  format: DossierFormat,
): ExportedDossier {
  assertNoManuscriptInExport(result);
  const stamp = safeDateStamp(result.asOf);
  const prefix = `wavehunter-batch-${result.catalogKind}-${stamp}`;

  if (format === 'json') {
    const payload = {
      schema: 'wavehunter-batch-dossier/v1',
      manuscriptTextIncluded: false as const,
      catalogKind: result.catalogKind,
      asOf: result.asOf,
      maxEvidenceAgeDays: result.maxEvidenceAgeDays,
      workMetadata: result.author,
      summary: result.summary,
      ruleHistogram: result.ruleHistogram,
      opportunities: result.items.map((item) => ({
        id: item.opportunity.id,
        publisher: item.opportunity.publisher,
        title: item.opportunity.title,
        verificationStatus: item.opportunity.verificationStatus,
        status: item.opportunity.status,
        fee: formatFeeSummary(item),
        officialSubmissionUrl: item.opportunity.officialSubmissionUrl,
        decision: item.report.decision,
        passCount: item.passCount,
        failCount: item.failCount,
        unknownCount: item.unknownCount,
        rules: item.report.rules,
      })),
    };
    const content = `${JSON.stringify(payload, null, 2)}\n`;
    return {
      format,
      filename: `${prefix}.json`,
      mimeType: 'application/json;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  if (format === 'csv') {
    const header = [
      'opportunity_id',
      'publisher',
      'title',
      'verification_status',
      'submission_status',
      'fee',
      'decision',
      'pass_rules',
      'fail_rules',
      'unknown_rules',
      'official_submission_url',
    ];
    const lines = [header.join(',')];
    for (const item of result.items) {
      lines.push(
        [
          item.opportunity.id,
          item.opportunity.publisher,
          item.opportunity.title,
          item.opportunity.verificationStatus,
          item.opportunity.status,
          formatFeeSummary(item),
          item.report.decision,
          String(item.passCount),
          String(item.failCount),
          String(item.unknownCount),
          item.opportunity.officialSubmissionUrl,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    const content = `${lines.join('\n')}\n`;
    return {
      format,
      filename: `${prefix}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  const mdLines: string[] = [
    `# WaveHunter Batch Eligibility Dossier (${result.catalogKind})`,
    '',
    `- **Evaluated as of**: \`${result.asOf}\` (max evidence age: ${result.maxEvidenceAgeDays} days)`,
    `- **Privacy attestation**: Manuscript text included = \`false\` (metadata-only local export)`,
    `- **Work metadata**: genre=\`${result.author.genre}\`, language=\`${result.author.language}\`, wordCount=\`${result.author.wordCount ?? 'unknown'}\`, aiUse=\`${result.author.aiUse}\``,
    `- **Catalog summary**: ${result.summary.totalEntries} evaluated (${result.summary.verifiedCount} verified · ${result.summary.needsReviewCount} needs review · ${result.summary.staleCount} stale · ${result.summary.disputedCount} disputed)`,
    `- **Decisions**: ${result.summary.eligibleCount} eligible · ${result.summary.needsManualVerificationCount} needs manual verification · ${result.summary.ineligibleCount} ineligible`,
    '',
    '| Publisher | Opportunity | Verification | Status | Fee | Decision | Pass / Fail / Unknown | Official URL |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const item of result.items) {
    mdLines.push(
      `| ${escapeMarkdownCell(item.opportunity.publisher)} | ${escapeMarkdownCell(item.opportunity.title)} | ${escapeMarkdownCell(item.opportunity.verificationStatus)} | ${escapeMarkdownCell(item.opportunity.status)} | ${escapeMarkdownCell(formatFeeSummary(item))} | ${escapeMarkdownCell(item.report.decision)} | ${item.passCount} / ${item.failCount} / ${item.unknownCount} | ${escapeMarkdownCell(item.opportunity.officialSubmissionUrl)} |`,
    );
  }

  const content = `${mdLines.join('\n')}\n`;
  return {
    format,
    filename: `${prefix}.md`,
    mimeType: 'text/markdown;charset=utf-8',
    content,
    manuscriptTextIncluded: false,
    byteLength: byteSize(content),
  };
}

/**
 * Export a side-by-side opportunity comparison matrix to Markdown, CSV, or JSON.
 */
export function exportComparisonDossier(
  matrix: ComparisonMatrix,
  format: DossierFormat,
): ExportedDossier {
  assertNoManuscriptInExport(matrix);
  const stamp = safeDateStamp(matrix.asOf);
  const prefix = `wavehunter-compare-${matrix.catalogKind}-${stamp}`;

  if (format === 'json') {
    const payload = {
      schema: 'wavehunter-comparison-dossier/v1',
      manuscriptTextIncluded: false as const,
      ...matrix,
    };
    const content = `${JSON.stringify(payload, null, 2)}\n`;
    return {
      format,
      filename: `${prefix}.json`,
      mimeType: 'application/json;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  if (format === 'csv') {
    const header = ['field', 'has_differences', ...matrix.columns.map((c) => c.publisher)];
    const lines = [header.map(escapeCsvCell).join(',')];
    for (const row of matrix.rows) {
      lines.push(
        [
          row.label,
          row.hasDifferences ? 'yes' : 'no',
          ...row.cells.map((cell) => cell.displayValue),
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    const content = `${lines.join('\n')}\n`;
    return {
      format,
      filename: `${prefix}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  const mdLines: string[] = [
    `# WaveHunter Side-by-Side Comparison (${matrix.catalogKind})`,
    '',
    `- **Compared as of**: \`${matrix.asOf}\``,
    `- **Privacy attestation**: Manuscript text included = \`false\``,
    `- **Differences**: ${matrix.differingRowCount} differing rows · ${matrix.sharedRowCount} shared rows`,
    '',
    `| Attribute | Diff | ${matrix.columns.map((c) => escapeMarkdownCell(c.publisher)).join(' | ')} |`,
    `| --- | --- | ${matrix.columns.map(() => '---').join(' | ')} |`,
  ];

  for (const row of matrix.rows) {
    mdLines.push(
      `| ${escapeMarkdownCell(row.label)} | ${row.hasDifferences ? 'Differs' : 'Same'} | ${row.cells.map((cell) => escapeMarkdownCell(cell.displayValue)).join(' | ')} |`,
    );
  }

  const content = `${mdLines.join('\n')}\n`;
  return {
    format,
    filename: `${prefix}.md`,
    mimeType: 'text/markdown;charset=utf-8',
    content,
    manuscriptTextIncluded: false,
    byteLength: byteSize(content),
  };
}

/**
 * Export a Catalog Evidence Freshness & Integrity Audit Report to Markdown,
 * CSV, or JSON.
 */
export function exportAuditDossier(
  report: CatalogAuditReport,
  format: DossierFormat,
): ExportedDossier {
  assertNoManuscriptInExport(report);
  const stamp = safeDateStamp(report.asOf);
  const prefix = `wavehunter-audit-${report.catalogKind}-${stamp}`;

  if (format === 'json') {
    const payload = {
      schema: 'wavehunter-audit-dossier/v1',
      manuscriptTextIncluded: false as const,
      ...report,
    };
    const content = `${JSON.stringify(payload, null, 2)}\n`;
    return {
      format,
      filename: `${prefix}.json`,
      mimeType: 'application/json;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  if (format === 'csv') {
    const header = [
      'opportunity_id',
      'publisher',
      'verification_status',
      'freshness',
      'oldest_evidence_age_days',
      'evidence_items',
      'structured_verified_rights',
      'finding_count',
    ];
    const lines = [header.join(',')];
    for (const rec of report.records) {
      lines.push(
        [
          rec.opportunityId,
          rec.publisher,
          rec.verificationStatus,
          rec.freshness,
          rec.oldestEvidenceAgeDays !== null ? String(rec.oldestEvidenceAgeDays) : 'unknown',
          String(rec.evidenceItemCount),
          rec.hasStructuredVerifiedRights ? 'yes' : 'no',
          String(rec.findingCount),
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    const content = `${lines.join('\n')}\n`;
    return {
      format,
      filename: `${prefix}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content,
      manuscriptTextIncluded: false,
      byteLength: byteSize(content),
    };
  }

  const { summary } = report;
  const mdLines: string[] = [
    `# WaveHunter Catalog Evidence Audit (${report.catalogKind})`,
    '',
    `- **Audited as of**: \`${report.asOf}\` (freshness limit: ${report.maxEvidenceAgeDays} days)`,
    `- **Privacy attestation**: Manuscript text included = \`false\``,
    `- **Verification status**: ${summary.verifiedCount} verified · ${summary.needsReviewCount} needs review · ${summary.staleCount} stale · ${summary.disputedCount} disputed`,
    `- **Freshness**: ${summary.freshCount} fresh · ${summary.expiringSoonCount} expiring soon · ${summary.expiredCount} expired · ${summary.futureInvalidCount} future invalid`,
    `- **Rights normalization**: ${summary.structuredVerifiedRightsCount} structured verified · ${summary.unstructuredRightsCount} unstructured/unknown`,
    `- **Findings**: ${summary.errorCount} errors · ${summary.warningCount} warnings · ${summary.infoCount} info`,
    '',
    '| Opportunity ID | Publisher | Verification | Freshness | Age (days) | Structured Rights | Findings |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const rec of report.records) {
    mdLines.push(
      `| ${escapeMarkdownCell(rec.opportunityId)} | ${escapeMarkdownCell(rec.publisher)} | ${escapeMarkdownCell(rec.verificationStatus)} | ${escapeMarkdownCell(rec.freshness)} | ${rec.oldestEvidenceAgeDays !== null ? rec.oldestEvidenceAgeDays : 'unknown'} | ${rec.hasStructuredVerifiedRights ? 'Yes' : 'No'} | ${rec.findingCount} |`,
    );
  }

  const content = `${mdLines.join('\n')}\n`;
  return {
    format,
    filename: `${prefix}.md`,
    mimeType: 'text/markdown;charset=utf-8',
    content,
    manuscriptTextIncluded: false,
    byteLength: byteSize(content),
  };
}
