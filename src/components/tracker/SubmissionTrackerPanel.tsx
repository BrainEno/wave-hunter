/**
 * Top-level Local Submission Tracker & Conflict Guard panel.
 *
 * Orchestrates work registry, submission logging, live conflict detection,
 * analytics, RFC 5545 .ics export, and portable JSON/CSV/Markdown backups.
 */

import { useMemo, useState } from 'react';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { computeTrackerAnalytics, computeUpcomingDeadlines } from '../../tracker/analytics';
import {
  buildAnnualSubmissionReview,
  exportAnnualReviewMarkdown,
} from '../../tracker/annualReview';
import { auditAllTrackerConflicts } from '../../tracker/conflictEngine';
import { exportTrackerToIcs } from '../../tracker/exportIcs';
import {
  exportDemoTrackerToCsv,
  exportDemoTrackerToJson,
  exportDemoTrackerToMarkdown,
} from '../../sandbox/demoSandbox';
import {
  exportTrackerToCsv,
  exportTrackerToJson,
  exportTrackerToMarkdown,
  importTrackerFromJson,
} from '../../tracker/storage';
import type {
  SubmissionRecord,
  SubmissionStatus,
  TrackedWork,
  TrackerState,
} from '../../tracker/types';
import { ActiveSubmissionsTable } from './ActiveSubmissionsTable';
import { BudgetAnalyticsCard } from './BudgetAnalyticsCard';
import { ConflictAlertBanner } from './ConflictAlertBanner';
import { WaveReplacementCard } from './WaveReplacementCard';
import { WorkRegistryCard } from './WorkRegistryCard';

interface SubmissionTrackerPanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly trackerState: TrackerState;
  readonly onTrackerStateChange: (next: TrackerState) => void;
  readonly defaultWordCount: number | null;
  readonly asOfIso: string;
  readonly isDemoSandbox?: boolean;
  readonly onResetDemoSandbox?: () => void;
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

export function SubmissionTrackerPanel({
  opportunities,
  trackerState,
  onTrackerStateChange,
  defaultWordCount,
  asOfIso,
  isDemoSandbox = false,
  onResetDemoSandbox,
}: SubmissionTrackerPanelProps): React.ReactElement {
  const { locale, t } = useI18n();
  const [importDraft, setImportDraft] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const oppMap = useMemo(() => new Map(opportunities.map((o) => [o.id, o])), [opportunities]);

  const conflicts = useMemo(
    () => auditAllTrackerConflicts(trackerState, oppMap, asOfIso),
    [trackerState, oppMap, asOfIso],
  );

  const analytics = useMemo(
    () => computeTrackerAnalytics(trackerState, oppMap, asOfIso),
    [trackerState, oppMap, asOfIso],
  );

  const upcomingDeadlines = useMemo(
    () => computeUpcomingDeadlines(trackerState, oppMap, asOfIso, 30),
    [trackerState, oppMap, asOfIso],
  );

  function handleAddWork(work: TrackedWork): void {
    onTrackerStateChange({
      ...trackerState,
      works: [...trackerState.works, work],
    });
  }

  function handleDeleteWork(workId: string): void {
    onTrackerStateChange({
      works: trackerState.works.filter((w) => w.id !== workId),
      submissions: trackerState.submissions.filter((s) => s.workId !== workId),
    });
  }

  function handleAddSubmission(record: SubmissionRecord): void {
    onTrackerStateChange({
      ...trackerState,
      submissions: [record, ...trackerState.submissions],
    });
  }

  function handleUpdateStatus(submissionId: string, nextStatus: SubmissionStatus): void {
    const now = new Date().toISOString();
    onTrackerStateChange({
      ...trackerState,
      submissions: trackerState.submissions.map((s) => {
        if (s.id !== submissionId) return s;
        const isTerminal =
          nextStatus === 'accepted' || nextStatus === 'rejected' || nextStatus === 'withdrawn';
        return {
          ...s,
          status: nextStatus,
          ...(isTerminal && s.decidedAt === undefined ? { decidedAt: now.slice(0, 10) } : {}),
          updatedAt: now,
        };
      }),
    });
  }

  function handleDeleteSubmission(submissionId: string): void {
    onTrackerStateChange({
      ...trackerState,
      submissions: trackerState.submissions.filter((s) => s.id !== submissionId),
    });
  }

  function handleImportJson(): void {
    const res = importTrackerFromJson(importDraft);
    if (!res.ok) {
      setImportError(res.errors.join(' '));
      setImportNotice(null);
      return;
    }
    onTrackerStateChange(res.state);
    setImportDraft('');
    setImportError(null);
    setImportNotice(t('tracker.importSuccess'));
  }

  function handleExportIcs(): void {
    const ics = exportTrackerToIcs(trackerState, oppMap, asOfIso);
    triggerDownload('wavehunter-submissions.ics', ics.content, 'text/calendar;charset=utf-8');
  }

  return (
    <section
      className="panel"
      aria-labelledby="tracker-heading"
      data-testid="submission-tracker-panel"
    >
      {isDemoSandbox && (
        <div className="demo-tracker-banner" role="status" data-testid="demo-tracker-banner">
          <div>
            <strong>{t('sandbox.demoTrackerBannerTitle')}</strong>
            <p className="panel__muted">{t('sandbox.demoTrackerBannerDesc')}</p>
          </div>
          {onResetDemoSandbox !== undefined && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onResetDemoSandbox}
              data-testid="demo-tracker-reset"
            >
              {t('sandbox.demoTrackerResetBtn')}
            </button>
          )}
        </div>
      )}
      <header className="panel__head">
        <div>
          <h2 id="tracker-heading">{t('tracker.title')}</h2>
          <p className="panel__subtitle">{t('tracker.subtitle')}</p>
        </div>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => onTrackerStateChange({ works: [], submissions: [] })}
          data-testid="tracker-reset-btn"
        >
          {t('tracker.clearAll')}
        </button>
      </header>

      <ConflictAlertBanner conflicts={conflicts} />
      <BudgetAnalyticsCard analytics={analytics} upcomingDeadlines={upcomingDeadlines} />
      <WaveReplacementCard
        trackerState={trackerState}
        opportunities={opportunities}
        asOfIso={asOfIso}
      />
      <WorkRegistryCard
        works={trackerState.works}
        onAddWork={handleAddWork}
        onDeleteWork={handleDeleteWork}
        defaultWordCount={defaultWordCount}
      />
      <ActiveSubmissionsTable
        works={trackerState.works}
        opportunities={opportunities}
        submissions={trackerState.submissions}
        onAddSubmission={handleAddSubmission}
        onUpdateStatus={handleUpdateStatus}
        onDeleteSubmission={handleDeleteSubmission}
      />

      <section className="subpanel" data-testid="tracker-export-card">
        <h3>{t('tracker.exportHeading')}</h3>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() =>
              triggerDownload(
                isDemoSandbox
                  ? 'SYNTHETIC-DEMO-tracker-backup.json'
                  : 'wavehunter-tracker-backup.json',
                isDemoSandbox
                  ? exportDemoTrackerToJson(trackerState, asOfIso)
                  : exportTrackerToJson(trackerState, asOfIso),
                'application/json;charset=utf-8',
              )
            }
            data-testid="tracker-export-json"
          >
            {t('tracker.exportJson')}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() =>
              triggerDownload(
                isDemoSandbox ? 'SYNTHETIC-DEMO-tracker.csv' : 'wavehunter-tracker.csv',
                isDemoSandbox
                  ? exportDemoTrackerToCsv(trackerState)
                  : exportTrackerToCsv(trackerState),
                'text/csv;charset=utf-8',
              )
            }
            data-testid="tracker-export-csv"
          >
            {t('tracker.exportCsv')}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() =>
              triggerDownload(
                isDemoSandbox ? 'SYNTHETIC-DEMO-tracker.md' : 'wavehunter-tracker.md',
                isDemoSandbox
                  ? exportDemoTrackerToMarkdown(trackerState, asOfIso)
                  : exportTrackerToMarkdown(trackerState, asOfIso),
                'text/markdown;charset=utf-8',
              )
            }
            data-testid="tracker-export-md"
          >
            {t('tracker.exportMd')}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleExportIcs}
            data-testid="tracker-export-ics"
          >
            {t('tracker.exportIcs')}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              const review = buildAnnualSubmissionReview(trackerState, 'all', asOfIso);
              triggerDownload(
                'wavehunter-annual-review.md',
                exportAnnualReviewMarkdown(review, locale),
                'text/markdown;charset=utf-8',
              );
            }}
            data-testid="tracker-export-annual-review"
          >
            {locale === 'zh-CN' ? '导出年度复盘报告 (MD)' : 'Download Annual Review (MD)'}
          </button>
        </div>

        <label className="field">
          <span className="field__label">{t('tracker.importJsonLabel')}</span>
          <textarea
            rows={4}
            value={importDraft}
            onChange={(e) => setImportDraft(e.currentTarget.value)}
            placeholder='{"schema":"wavehunter-submission-tracker/v1",...}'
            data-testid="tracker-import-textarea"
          />
        </label>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleImportJson}
            disabled={importDraft.trim().length === 0}
            data-testid="tracker-import-btn"
          >
            {t('tracker.importJsonButton')}
          </button>
        </div>
        {importNotice && (
          <p className="status-ok" data-testid="tracker-import-success">
            {importNotice}
          </p>
        )}
        {importError && (
          <p className="inline-error" role="alert" data-testid="tracker-import-error">
            {importError}
          </p>
        )}
      </section>
    </section>
  );
}
