/** A single opportunity summary card in the catalog list. */

import type { CatalogProvenance, Opportunity } from '../domain/opportunity';
import { formatDeadline, formatFee, formatType } from './format';
import { ProvenanceBadge, StatusBadge, VerificationBadge } from './Badges';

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
  const deadlineLabel = formatDeadline(opportunity.deadline);
  const feeLabel = formatFee(opportunity.fee);
  return (
    <button
      type="button"
      className={`card${selected ? ' card--selected' : ''}`}
      onClick={() => onSelect(opportunity.id)}
      aria-pressed={selected}
      data-testid={`opportunity-card-${opportunity.id}`}
    >
      <div className="card__head">
        <h3 className="card__title">{opportunity.title}</h3>
        <div className="card__badges">
          {provenanceKind !== undefined && <ProvenanceBadge kind={provenanceKind} />}
          <StatusBadge status={opportunity.status} />
          <VerificationBadge verification={opportunity.verificationStatus} />
        </div>
      </div>
      <p className="card__meta">
        <span className="card__publisher">{opportunity.publisher}</span>
        <span className="card__type">{formatType(opportunity.opportunityType)}</span>
      </p>
      <dl className="card__facts">
        <div>
          <dt>Deadline</dt>
          <dd>{deadlineLabel}</dd>
        </div>
        <div>
          <dt>Fee</dt>
          <dd>{feeLabel}</dd>
        </div>
        <div>
          <dt>Genres</dt>
          <dd>{opportunity.genres.join(', ') || '—'}</dd>
        </div>
      </dl>
    </button>
  );
}
