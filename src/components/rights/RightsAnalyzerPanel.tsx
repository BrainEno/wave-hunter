/**
 * Top-level Literary Rights & Contract Clause Risk Analyzer panel.
 */

import { useMemo, useState } from 'react';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { analyzeOpportunityRights, buildRightsComparisonMatrix } from '../../rights/analyzer';
import { exportRightsMatrixToCsv, exportRightsMatrixToMarkdown } from '../../rights/exportMatrix';
import { ClauseScannerCard } from './ClauseScannerCard';
import { RightsComparisonMatrix } from './RightsComparisonMatrix';

interface RightsAnalyzerPanelProps {
  readonly opportunities: readonly Opportunity[];
}

export function RightsAnalyzerPanel({
  opportunities,
}: RightsAnalyzerPanelProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';
  const [selectedId, setSelectedId] = useState<string>(opportunities[0]?.id ?? '');

  const effectiveId = opportunities.some((o) => o.id === selectedId)
    ? selectedId
    : (opportunities[0]?.id ?? '');

  const matrixRows = useMemo(() => buildRightsComparisonMatrix(opportunities), [opportunities]);

  const selectedOpp = useMemo(
    () => opportunities.find((o) => o.id === effectiveId),
    [opportunities, effectiveId],
  );

  const detailedAnalysis = useMemo(
    () => (selectedOpp ? analyzeOpportunityRights(selectedOpp) : null),
    [selectedOpp],
  );

  return (
    <section className="panel" aria-labelledby="rights-heading" data-testid="rights-analyzer-panel">
      <header className="panel__head">
        <div>
          <h2 id="rights-heading">{t('rights.title')}</h2>
          <p className="panel__subtitle">{t('rights.subtitle')}</p>
        </div>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              const csv = exportRightsMatrixToCsv(opportunities);
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'wavehunter-rights-matrix.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            data-testid="rights-export-csv"
          >
            {isZh ? '导出版权矩阵 (CSV)' : 'Export Matrix (CSV)'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              const md = exportRightsMatrixToMarkdown(
                opportunities,
                new Date().toISOString(),
                locale,
              );
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'wavehunter-rights-matrix.md';
              a.click();
              URL.revokeObjectURL(url);
            }}
            data-testid="rights-export-md"
          >
            {isZh ? '导出版权报告 (MD)' : 'Export Report (MD)'}
          </button>
        </div>
      </header>

      <ClauseScannerCard />

      <RightsComparisonMatrix
        rows={matrixRows}
        selectedOpportunityId={effectiveId}
        onSelectOpportunity={setSelectedId}
      />

      {detailedAnalysis && (
        <section className="subpanel" data-testid="rights-detail-card">
          <div className="subpanel__head">
            <h3>
              {t('rights.detailHeading')} — {detailedAnalysis.publisher}
            </h3>
            <label className="field field--inline">
              <span className="field__label">{t('rights.selectOpp')}</span>
              <select
                value={effectiveId}
                onChange={(e) => setSelectedId(e.currentTarget.value)}
                data-testid="rights-opp-select"
              >
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.publisher} — {o.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="rights-summary-callout">
            {isZh ? detailedAnalysis.writerSummaryZh : detailedAnalysis.writerSummaryEn}
          </p>

          <div className="dimensions-grid">
            {detailedAnalysis.findings.map((finding) => (
              <div key={finding.dimensionId} className="dimension-card">
                <div className="dimension-card__head">
                  <strong>{isZh ? finding.labelZh : finding.labelEn}</strong>
                  <span className="badge badge--review">{finding.status}</span>
                </div>
                <p className="muted">{isZh ? finding.explanationZh : finding.explanationEn}</p>
                {finding.questionToAskEn && (
                  <p className="editor-question">
                    {isZh ? finding.questionToAskZh : finding.questionToAskEn}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
