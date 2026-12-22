/** Full opportunity detail view with explicit unknown/stale states and bilingual comparison. */

import { useState } from 'react';
import type { CatalogProvenance, Opportunity } from '../domain/opportunity';
import { useI18n } from '../i18n/I18nContext';
import {
  formatAiPolicy,
  formatDeadline,
  formatFee,
  formatGenre,
  formatLastVerified,
  formatPreviouslyPublished,
  formatSimultaneous,
  formatSourceType,
  formatType,
  formatUnknown,
  formatWordCount,
} from './format';
import { ProvenanceBadge, StatusBadge, TranslationSourceBadge, VerificationBadge } from './Badges';

interface OpportunityDetailProps {
  readonly opportunity: Opportunity;
  readonly provenanceKind?: CatalogProvenance['kind'];
  readonly onClose: () => void;
  readonly onCheckEligibility?: (opportunityId: string) => void;
  readonly onTranslateWithAgent?: (opportunityId: string) => void;
}

export function OpportunityDetail({
  opportunity,
  provenanceKind,
  onClose,
  onCheckEligibility,
  onTranslateWithAgent,
}: OpportunityDetailProps): React.ReactElement {
  const { locale, t, getLocalizedOpportunity } = useI18n();
  const [showOriginalEn, setShowOriginalEn] = useState<boolean>(false);
  const view = getLocalizedOpportunity(opportunity);
  const unknownLabel = formatUnknown(locale);
  const isTranslated = locale === 'zh-CN' && view.sourceKind !== 'original_en';

  return (
    <section className="detail" aria-label={`Detail for ${view.title}`}>
      <div className="detail__head">
        <div>
          <h2 className="detail__title" data-testid="detail-title">
            {view.title}
          </h2>
          <p className="detail__subtitle">
            {opportunity.publisher} · {formatType(opportunity.opportunityType, locale)}
          </p>
        </div>
        <div className="detail__actions">
          {onCheckEligibility !== undefined && (
            <button
              type="button"
              className="btn btn--small btn--primary"
              onClick={() => onCheckEligibility(opportunity.id)}
              data-testid="detail-check-eligibility"
            >
              {t('detail.checkEligibility')}
            </button>
          )}
          {onTranslateWithAgent !== undefined && (
            <button
              type="button"
              className="btn btn--small"
              onClick={() => onTranslateWithAgent(opportunity.id)}
              data-testid="detail-translate-with-agent"
            >
              {t('detail.translateWithAgent')}
            </button>
          )}
          <button type="button" className="detail__close" onClick={onClose}>
            {t('detail.close')}
          </button>
        </div>
      </div>

      <div className="detail__badges">
        {provenanceKind !== undefined && <ProvenanceBadge kind={provenanceKind} />}
        <StatusBadge status={opportunity.status} />
        <VerificationBadge verification={opportunity.verificationStatus} />
        <TranslationSourceBadge sourceKind={view.sourceKind} isStale={view.isStale} />
        <span className="detail__verified">
          {t('detail.lastVerified')} {formatLastVerified(opportunity.lastVerifiedAt, locale)}
        </span>
      </div>

      {view.isStale && (
        <div className="demo-banner" role="status" data-testid="detail-stale-fallback-notice">
          <p>{t('detail.staleFallbackNotice')}</p>
        </div>
      )}

      {isTranslated && (
        <div className="detail__bilingual-bar">
          <button
            type="button"
            className="btn btn--small"
            onClick={() => setShowOriginalEn((prev) => !prev)}
            data-testid="detail-toggle-original-en"
          >
            {showOriginalEn ? t('detail.hideOriginalEn') : t('detail.showOriginalEn')}
          </button>
          {view.translatorAgent !== undefined && (
            <span className="detail__translator-meta">{view.translatorAgent}</span>
          )}
        </div>
      )}

      <p className="detail__summary" data-testid="detail-summary">
        {view.submissionRequirementsSummary}
      </p>
      {isTranslated && showOriginalEn && (
        <p className="detail__original-en" data-testid="detail-original-en-summary">
          <strong>{t('detail.originalEnLabel')}</strong> {opportunity.submissionRequirementsSummary}
        </p>
      )}

      <dl className="detail__grid">
        <Field
          label={t('field.deadline')}
          value={formatDeadline(opportunity.deadline, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.wordCount')}
          value={formatWordCount(opportunity.wordCount, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.submissionFee')}
          value={formatFee(opportunity.fee, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.simultaneous')}
          value={formatSimultaneous(opportunity.simultaneousSubmissions, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.aiPolicy')}
          value={formatAiPolicy(opportunity.aiPolicy, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.previouslyPublished')}
          value={formatPreviouslyPublished(opportunity.previouslyPublished, locale)}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.languages')}
          value={opportunity.languages.join(', ') || unknownLabel}
          unknownLabel={unknownLabel}
        />
        <Field
          label={t('field.genres')}
          value={
            opportunity.genres
              .map((g) => formatGenre(g, locale))
              .join(locale === 'zh-CN' ? '、' : ', ') || unknownLabel
          }
          unknownLabel={unknownLabel}
        />
      </dl>

      <div className="detail__section">
        <h3>{t('detail.rightsSummary')}</h3>
        <p>{view.rightsSummary}</p>
        {isTranslated && showOriginalEn && (
          <p className="detail__original-en">
            <strong>{t('detail.originalEnLabel')}</strong> {opportunity.rightsSummary}
          </p>
        )}
      </div>

      {view.aiPolicySummary !== undefined && (
        <div className="detail__section">
          <h3>{t('detail.aiPolicyNote')}</h3>
          <p>{view.aiPolicySummary}</p>
          {isTranslated && showOriginalEn && opportunity.aiPolicy.summary !== undefined && (
            <p className="detail__original-en">
              <strong>{t('detail.originalEnLabel')}</strong> {opportunity.aiPolicy.summary}
            </p>
          )}
        </div>
      )}

      <div className="detail__section">
        <h3>{t('detail.officialSource')}</h3>
        <p>
          <a href={opportunity.officialSubmissionUrl} target="_blank" rel="noreferrer noopener">
            {opportunity.officialSubmissionUrl}
          </a>
        </p>
      </div>

      <div className="detail__section">
        <h3>{t('detail.sourceEvidence')}</h3>
        {opportunity.evidence.length === 0 ? (
          <p className="detail__unknown">{t('detail.noEvidence')}</p>
        ) : (
          <ul className="evidence">
            {opportunity.evidence.map((evidence) => {
              const localizedExcerpt = view.evidenceExcerpts[evidence.sourceId] ?? evidence.excerpt;
              return (
                <li key={evidence.sourceId} className="evidence__item">
                  <p className="evidence__url">
                    <a href={evidence.sourceUrl} target="_blank" rel="noreferrer noopener">
                      {evidence.sourceUrl}
                    </a>
                  </p>
                  {localizedExcerpt !== undefined && (
                    <blockquote className="rule-item__excerpt">{localizedExcerpt}</blockquote>
                  )}
                  {isTranslated &&
                    showOriginalEn &&
                    evidence.excerpt !== undefined &&
                    localizedExcerpt !== evidence.excerpt && (
                      <p className="detail__original-en">
                        <strong>{t('detail.originalEnLabel')}</strong> {evidence.excerpt}
                      </p>
                    )}
                  <p className="evidence__meta">
                    {t('detail.evidenceType')} {formatSourceType(evidence.sourceType, locale)} ·{' '}
                    {t('detail.evidenceRetrieved')}{' '}
                    {formatLastVerified(evidence.retrievedAt, locale)} ·{' '}
                    {t('detail.evidenceMethod')} {evidence.verificationMethod}
                  </p>
                  <p className="evidence__fields">
                    {t('detail.evidenceFields')} {evidence.claimFields.join(', ') || unknownLabel}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  unknownLabel,
}: {
  label: string;
  value: string;
  unknownLabel: string;
}): React.ReactElement {
  const isUnknown = value === unknownLabel || value === 'unknown';
  return (
    <div className="detail__field">
      <dt>{label}</dt>
      <dd className={isUnknown ? 'detail__unknown' : undefined}>{value}</dd>
    </div>
  );
}
