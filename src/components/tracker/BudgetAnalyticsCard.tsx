/**
 * Portfolio analytics, reading-fee ledger, and 30-day upcoming deadline radar.
 */

import { useI18n } from '../../i18n/I18nContext';
import type { TrackerAnalytics, UpcomingDeadlineItem } from '../../tracker/types';

interface BudgetAnalyticsCardProps {
  readonly analytics: TrackerAnalytics;
  readonly upcomingDeadlines: readonly UpcomingDeadlineItem[];
}

export function BudgetAnalyticsCard({
  analytics,
  upcomingDeadlines,
}: BudgetAnalyticsCardProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';

  return (
    <section className="subpanel" data-testid="tracker-analytics-card">
      <h3>{t('tracker.analyticsHeading')}</h3>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card__label">{t('tracker.metricTotal')}</span>
          <strong className="kpi-card__value" data-testid="tracker-metric-total">
            {analytics.totalSubmissions}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('tracker.metricActive')}</span>
          <strong className="kpi-card__value" data-testid="tracker-metric-active">
            {analytics.activeCount}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('tracker.metricAccepted')}</span>
          <strong className="kpi-card__value" data-testid="tracker-metric-accepted">
            {analytics.statusCounts.accepted}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('tracker.metricAcceptanceRate')}</span>
          <strong className="kpi-card__value">
            {analytics.acceptanceRatePercent !== null ? `${analytics.acceptanceRatePercent}%` : '—'}
          </strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">{t('tracker.metricMedianDays')}</span>
          <strong className="kpi-card__value">
            {analytics.responseTimeStats.medianDays !== null
              ? `${analytics.responseTimeStats.medianDays}d`
              : '—'}
          </strong>
        </div>
      </div>

      <div className="analytics-split">
        <div>
          <h4>{t('tracker.metricFeesByCurrency')}</h4>
          {analytics.feeSummaries.length === 0 ? (
            <p className="muted">{t('tracker.noFeesPaid')}</p>
          ) : (
            <ul className="compact-list" data-testid="tracker-fee-ledger">
              {analytics.feeSummaries.map((f) => (
                <li key={f.currency}>
                  <strong>
                    {f.currency} {f.totalPaid.toFixed(2)}
                  </strong>{' '}
                  <span className="muted">
                    ({f.paidSubmissionCount} {isZh ? '笔' : 'paid'})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4>{t('tracker.deadlinesHeading')}</h4>
          {upcomingDeadlines.length === 0 ? (
            <p className="muted">{t('tracker.noUpcomingDeadlines')}</p>
          ) : (
            <ul className="compact-list" data-testid="tracker-upcoming-deadlines">
              {upcomingDeadlines.map((d) => (
                <li key={d.submissionId}>
                  <strong>{d.publisherName}</strong> — {d.workTitle}{' '}
                  <span className="badge badge--unknown">
                    {d.deadlineAt.slice(0, 10)} ({d.daysRemaining}d)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
