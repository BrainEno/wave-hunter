/** A single opportunity summary card in the catalog list. */

import type { CatalogProvenance, Opportunity } from '../domain/opportunity';
import { useI18n } from '../i18n/I18nContext';
import { formatDeadline, formatFee, formatGenre, formatType } from './format';
import { ProvenanceBadge, StatusBadge, TranslationSourceBadge, VerificationBadge } from './Badges';

interface OpportunityCardProps {
  readonly opportunity: Opportunity;
  readonly provenanceKind?: CatalogProvenance['kind'];
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

export function OpportunityCard({
  opportunity,
  provenanceKind,
  selected,
  onSelect,
}: OpportunityCardProps): React.ReactElement {
  const { locale, t, getLocalizedOpportunity } = useI18n();
  const view = getLocalizedOpportunity(opportunity);
  const deadlineLabel = formatDeadline(opportunity.deadline, locale);
  const feeLabel = formatFee(opportunity.fee, locale);
  const genresLabel =
    opportunity.genres.map((g) => formatGenre(g, locale)).join(locale === 'zh-CN' ? '、' : ', ') ||
    '—';

  return (
    <button
      type="button"
      className={`card${selected ? ' card--selected' : ''}`}
      onClick={() => onSelect(opportunity.id)}
      aria-pressed={selected}
      data-testid={`opportunity-card-${opportunity.id}`}
    >
      <div className="card__head">
        <h3 className="card__title">{view.title}</h3>
        <div className="card__badges">
          {provenanceKind !== undefined && <ProvenanceBadge kind={provenanceKind} />}
          <StatusBadge status={opportunity.status} />
          <VerificationBadge verification={opportunity.verificationStatus} />
          <TranslationSourceBadge sourceKind={view.sourceKind} isStale={view.isStale} />
        </div>
      </div>
      <p className="card__meta">
        <span className="card__publisher">{opportunity.publisher}</span>
        <span className="card__type">{formatType(opportunity.opportunityType, locale)}</span>
      </p>
      <dl className="card__facts">
        <div>
          <dt>{t('field.deadline')}</dt>
          <dd>{deadlineLabel}</dd>
        </div>
        <div>
          <dt>{t('field.fee')}</dt>
          <dd>{feeLabel}</dd>
        </div>
        <div>
          <dt>{t('field.genres')}</dt>
          <dd>{genresLabel}</dd>
        </div>
      </dl>
    </button>
  );
}
