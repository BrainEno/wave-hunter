/**
 * Atelier Press — Literary Magazine Cover-Card Grid View.
 *
 * Displays opportunities as tactile editorial folio cards with a warm brass/vermilion
 * spine accent, verified seal, structured metadata strips, and direct actions.
 */

import { Icon } from '../../design-system/icons/Icon';
import { StatusRibbon } from '../../design-system/patterns/StatusRibbon';
import { Badge } from '../../design-system/primitives/Badge';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { formatFee, formatWordCount } from '../format';

export interface MagazineGridViewProps {
  readonly opportunities: readonly Opportunity[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onCheckEligibility: (id: string) => void;
  readonly onTranslateWithAgent: (id: string) => void;
}

export function MagazineGridView({
  opportunities,
  selectedId,
  onSelect,
  onCheckEligibility,
  onTranslateWithAgent,
}: MagazineGridViewProps): React.ReactElement {
  const { locale, getLocalizedOpportunity } = useI18n();
  const isZh = locale === 'zh-CN';

  return (
    <div className="magazine-grid" data-testid="magazine-grid-view">
      {opportunities.map((opp, idx) => {
        const view = getLocalizedOpportunity(opp);
        const isSelected = selectedId === opp.id;
        const folioNo = String(idx + 1).padStart(2, '0');

        return (
          <article
            key={opp.id}
            className={`magazine-card ${isSelected ? 'magazine-card--selected' : ''}`}
            data-testid={`magazine-card-${opp.id}`}
          >
            <div className="magazine-card__header">
              <span className="magazine-card__folio">NO. {folioNo}</span>
              <StatusRibbon status={opp.status} label={opp.status.toUpperCase()} />
            </div>

            <div className="magazine-card__publisher">{opp.publisher}</div>
            <h3 className="magazine-card__title">{view.title}</h3>
            <p className="magazine-card__summary">{view.submissionRequirementsSummary}</p>

            <div className="magazine-card__facts">
              <div className="magazine-card__fact">
                <span>{isZh ? '字数' : 'Words'}</span>
                <strong className="tabular-num">{formatWordCount(opp.wordCount)}</strong>
              </div>
              <div className="magazine-card__fact">
                <span>{isZh ? '费用' : 'Fee'}</span>
                <strong className="tabular-num">{formatFee(opp.fee)}</strong>
              </div>
              <div className="magazine-card__fact">
                <span>{isZh ? '一稿多投' : 'Simultaneous'}</span>
                <strong>{opp.simultaneousSubmissions}</strong>
              </div>
            </div>

            <div className="magazine-card__tags">
              <Badge
                tone={opp.verificationStatus === 'verified' ? 'ok' : 'warn'}
                icon={opp.verificationStatus === 'verified' ? 'verified' : 'warning'}
                stamp
              >
                {opp.verificationStatus}
              </Badge>
              {opp.genres.slice(0, 3).map((g) => (
                <Badge key={g} tone="neutral">
                  {g}
                </Badge>
              ))}
            </div>

            <div className="magazine-card__actions">
              <button type="button" className="btn btn--primary" onClick={() => onSelect(opp.id)}>
                <Icon name="book-open" size={14} />
                <span>{isZh ? '精读详情' : 'Inspect Folio'}</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => onCheckEligibility(opp.id)}
              >
                {isZh ? '查资格' : 'Eligibility'}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => onTranslateWithAgent(opp.id)}
              >
                {isZh ? '译介' : 'Translate'}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
