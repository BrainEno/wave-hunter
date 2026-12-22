/**
 * Open Agentic Web Profile 0.2 Conformance & Privacy Self-Audit Panel.
 */

import { useMemo, useState } from 'react';
import {
  exportConformanceReportJson,
  exportConformanceReportMarkdown,
  runConformanceAudit,
} from '../conformance/auditRunner';
import type { ConformanceStatus } from '../conformance/types';
import type { Opportunity } from '../domain/opportunity';
import { useI18n } from '../i18n/I18nContext';
import type { TrackerState } from '../tracker/types';

interface ConformancePanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly catalogKind: 'real' | 'synthetic';
  readonly trackerState: TrackerState;
}

function statusBadgeClass(status: ConformanceStatus): string {
  if (status === 'pass') return 'badge badge--open';
  if (status === 'warn') return 'badge badge--unknown';
  return 'badge badge--closed';
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ConformancePanel({
  opportunities,
  catalogKind,
  trackerState,
}: ConformancePanelProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';
  const [auditTick, setAuditTick] = useState(0);

  const report = useMemo(() => {
    void auditTick;
    return runConformanceAudit({
      opportunities,
      catalogKind,
      trackerState,
    });
  }, [opportunities, catalogKind, trackerState, auditTick]);

  return (
    <section
      className="panel"
      aria-labelledby="conformance-heading"
      data-testid="conformance-panel"
    >
      <header className="panel__head">
        <div>
          <h2 id="conformance-heading">{t('conformance.title')}</h2>
          <p className="panel__subtitle">{t('conformance.subtitle')}</p>
        </div>
        <span className="privacy-pill">{t('conformance.privacyBadge')}</span>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card__label">{t('conformance.overallScore')}</span>
          <strong className="kpi-card__value" data-testid="conformance-score">
            {report.counts.scorePercent}%
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('conformance.statusPass')}</span>
          <strong className="kpi-card__value">{report.counts.pass}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('conformance.statusWarn')}</span>
          <strong className="kpi-card__value">{report.counts.warn}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('conformance.statusFail')}</span>
          <strong className="kpi-card__value">{report.counts.fail}</strong>
        </div>
      </div>

      <div className="panel__actions">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setAuditTick((n) => n + 1)}
          data-testid="conformance-rerun-btn"
        >
          {t('conformance.rerun')}
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() =>
            triggerDownload(
              'wavehunter-conformance-audit.json',
              exportConformanceReportJson(report),
              'application/json;charset=utf-8',
            )
          }
          data-testid="conformance-export-json"
        >
          {t('conformance.exportJson')}
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() =>
            triggerDownload(
              'wavehunter-conformance-audit.md',
              exportConformanceReportMarkdown(report, locale),
              'text/markdown;charset=utf-8',
            )
          }
          data-testid="conformance-export-md"
        >
          {t('conformance.exportMd')}
        </button>
      </div>

      <div className="table-scroll">
        <table className="data-table" data-testid="conformance-checks-table">
          <thead>
            <tr>
              <th>{t('conformance.colCheck')}</th>
              <th>{t('conformance.colCategory')}</th>
              <th>{t('conformance.colStatus')}</th>
              <th>{t('conformance.colMetric')}</th>
              <th>{t('conformance.colDetail')}</th>
            </tr>
          </thead>
          <tbody>
            {report.checks.map((check) => (
              <tr key={check.id} data-testid={`conformance-check-${check.id}`}>
                <td>
                  <strong>{isZh ? check.titleZh : check.titleEn}</strong>
                </td>
                <td>
                  <code>{check.category}</code>
                </td>
                <td>
                  <span className={statusBadgeClass(check.status)}>
                    {check.status.toUpperCase()}
                  </span>
                </td>
                <td>{check.metric ?? '—'}</td>
                <td>{isZh ? check.detailZh : check.detailEn}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
