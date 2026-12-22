/**
 * Form to log a new submission and interactive table to update statuses.
 */

import { useState } from 'react';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import type { MessageKey } from '../../i18n/messages';
import {
  SUBMISSION_STATUSES,
  type SubmissionRecord,
  type SubmissionStatus,
  type TrackedWork,
} from '../../tracker/types';

interface ActiveSubmissionsTableProps {
  readonly works: readonly TrackedWork[];
  readonly opportunities: readonly Opportunity[];
  readonly submissions: readonly SubmissionRecord[];
  readonly onAddSubmission: (record: SubmissionRecord) => void;
  readonly onUpdateStatus: (submissionId: string, nextStatus: SubmissionStatus) => void;
  readonly onDeleteSubmission: (submissionId: string) => void;
}

export function ActiveSubmissionsTable({
  works,
  opportunities,
  submissions,
  onAddSubmission,
  onUpdateStatus,
  onDeleteSubmission,
}: ActiveSubmissionsTableProps): React.ReactElement {
  const { locale, t } = useI18n();
  const [selectedWorkId, setSelectedWorkId] = useState<string>(works[0]?.id ?? '');
  const [selectedOppId, setSelectedOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [status, setStatus] = useState<SubmissionStatus>('submitted');
  const [submittedAt, setSubmittedAt] = useState<string>(new Date().toISOString().slice(0, 10));
  const [expectedDays, setExpectedDays] = useState<string>('90');
  const [feeAmount, setFeeAmount] = useState<string>('0');
  const [feeCurrency, setFeeCurrency] = useState<string>('USD');
  const [exclusivityUntil, setExclusivityUntil] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const effectiveWorkId = works.some((w) => w.id === selectedWorkId)
    ? selectedWorkId
    : (works[0]?.id ?? '');
  const effectiveOppId = opportunities.some((o) => o.id === selectedOppId)
    ? selectedOppId
    : (opportunities[0]?.id ?? '');

  const workTitleById = new Map(works.map((w) => [w.id, w.title]));

  function handleAdd(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!effectiveWorkId) {
      setError(
        locale === 'zh-CN'
          ? '请先在上方登记至少一部作品。'
          : 'Please register at least one work above first.',
      );
      return;
    }
    const opp = opportunities.find((o) => o.id === effectiveOppId);
    if (!opp) {
      setError(locale === 'zh-CN' ? '请选择投稿机会。' : 'Please select an opportunity.');
      return;
    }

    const parsedFee = Number(feeAmount);
    const parsedDays = Number.parseInt(expectedDays, 10);
    const now = new Date().toISOString();

    const record: SubmissionRecord = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      workId: effectiveWorkId,
      opportunityId: opp.id,
      publisherName: opp.publisher,
      opportunityTitle: opp.title,
      officialUrl: opp.officialSubmissionUrl,
      status,
      ...(status !== 'planned' && submittedAt ? { submittedAt } : {}),
      ...(status === 'accepted' || status === 'rejected' || status === 'withdrawn'
        ? { decidedAt: now.slice(0, 10) }
        : {}),
      ...(Number.isInteger(parsedDays) && parsedDays > 0 && parsedDays <= 1095
        ? { expectedResponseDays: parsedDays }
        : {}),
      ...(Number.isFinite(parsedFee) && parsedFee > 0
        ? { feePaidAmount: parsedFee, feePaidCurrency: feeCurrency.trim().toUpperCase() || 'USD' }
        : {}),
      ...(exclusivityUntil ? { rightsExclusivityUntil: exclusivityUntil } : {}),
      createdAt: now,
      updatedAt: now,
    };

    onAddSubmission(record);
    setError(null);
  }

  return (
    <section className="subpanel" data-testid="tracker-submissions-section">
      <h3>{t('tracker.logHeading')}</h3>
      <form className="tracker-form" onSubmit={handleAdd}>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">{t('tracker.selectWork')}</span>
            <select
              value={effectiveWorkId}
              onChange={(e) => setSelectedWorkId(e.currentTarget.value)}
              disabled={works.length === 0}
              data-testid="tracker-sub-work"
            >
              {works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.wordCount}w)
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.selectOpportunity')}</span>
            <select
              value={effectiveOppId}
              onChange={(e) => setSelectedOppId(e.currentTarget.value)}
              data-testid="tracker-sub-opp"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.publisher} — {o.title}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.statusLabel')}</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.currentTarget.value as SubmissionStatus)}
              data-testid="tracker-sub-status"
            >
              {SUBMISSION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`tracker.status.${s}` as MessageKey)}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.submittedDateLabel')}</span>
            <input
              type="date"
              value={submittedAt}
              onChange={(e) => setSubmittedAt(e.currentTarget.value)}
              data-testid="tracker-sub-date"
            />
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.expectedDaysLabel')}</span>
            <input
              type="number"
              min={1}
              max={1095}
              value={expectedDays}
              onChange={(e) => setExpectedDays(e.currentTarget.value)}
              data-testid="tracker-sub-days"
            />
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.feeAmountLabel')}</span>
            <input
              type="number"
              min={0}
              max={10000}
              step="0.5"
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.currentTarget.value)}
              data-testid="tracker-sub-fee"
            />
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.feeCurrencyLabel')}</span>
            <input
              type="text"
              maxLength={3}
              value={feeCurrency}
              onChange={(e) => setFeeCurrency(e.currentTarget.value.toUpperCase())}
              data-testid="tracker-sub-currency"
            />
          </label>

          <label className="field">
            <span className="field__label">{t('tracker.exclusivityUntilLabel')}</span>
            <input
              type="date"
              value={exclusivityUntil}
              onChange={(e) => setExclusivityUntil(e.currentTarget.value)}
              data-testid="tracker-sub-exclusivity"
            />
          </label>
        </div>

        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="panel__actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={works.length === 0}
            data-testid="tracker-add-sub-btn"
          >
            {t('tracker.addSubmission')}
          </button>
        </div>
      </form>

      <h3>{t('tracker.tableHeading')}</h3>
      {submissions.length === 0 ? (
        <p className="muted" data-testid="tracker-no-subs">
          {t('tracker.noSubmissions')}
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table" data-testid="tracker-sub-table">
            <thead>
              <tr>
                <th>{t('tracker.colWork')}</th>
                <th>{t('tracker.colPublisher')}</th>
                <th>{t('tracker.colStatus')}</th>
                <th>{t('tracker.colSubmitted')}</th>
                <th>{t('tracker.colFee')}</th>
                <th>{t('tracker.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.id} data-testid={`tracker-sub-row-${sub.id}`}>
                  <td>{workTitleById.get(sub.workId) ?? sub.workId}</td>
                  <td>
                    <strong>{sub.publisherName}</strong>
                    <div className="muted">{sub.opportunityTitle}</div>
                  </td>
                  <td>
                    <select
                      aria-label={`${sub.publisherName} status`}
                      value={sub.status}
                      onChange={(e) =>
                        onUpdateStatus(sub.id, e.currentTarget.value as SubmissionStatus)
                      }
                      data-testid={`tracker-row-status-${sub.id}`}
                    >
                      {SUBMISSION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`tracker.status.${s}` as MessageKey)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{sub.submittedAt ?? '—'}</td>
                  <td>
                    {sub.feePaidAmount !== undefined && sub.feePaidAmount > 0
                      ? `${sub.feePaidCurrency ?? ''} ${sub.feePaidAmount.toFixed(2)}`
                      : '—'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => onDeleteSubmission(sub.id)}
                      data-testid={`tracker-del-sub-${sub.id}`}
                    >
                      {t('tracker.removeSubmission')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
