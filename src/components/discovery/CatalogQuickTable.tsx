/**
 * Atelier Press — High-Density Scannable Catalog Quick Table View.
 */

import { StatusRibbon } from '../../design-system/patterns/StatusRibbon';
import { Badge } from '../../design-system/primitives/Badge';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { formatFee, formatWordCount } from '../format';

export interface CatalogQuickTableProps {
  readonly opportunities: readonly Opportunity[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}

export function CatalogQuickTable({
  opportunities,
  selectedId,
  onSelect,
}: CatalogQuickTableProps): React.ReactElement {
  const { locale, getLocalizedOpportunity } = useI18n();
  const isZh = locale === 'zh-CN';

  return (
    <div className="table-scroll" data-testid="catalog-quick-table-view">
      <table className="data-table">
        <thead>
          <tr>
            <th>{isZh ? '出版商与征稿项目' : 'Publisher & Opportunity'}</th>
            <th>{isZh ? '状态' : 'Status'}</th>
            <th>{isZh ? '体裁' : 'Genres'}</th>
            <th>{isZh ? '字数' : 'Word Limit'}</th>
            <th>{isZh ? '费用' : 'Fee'}</th>
            <th>{isZh ? '一稿多投' : 'Simultaneous'}</th>
            <th>{isZh ? '核验' : 'Trust'}</th>
          </tr>
        </thead>
        <tbody>
          {opportunities.map((opp) => {
            const view = getLocalizedOpportunity(opp);
            const active = selectedId === opp.id;
            return (
              <tr
                key={opp.id}
                className={active ? 'quick-table-row quick-table-row--active' : 'quick-table-row'}
                onClick={() => onSelect(opp.id)}
              >
                <td>
                  <strong>{opp.publisher}</strong>
                  <div className="muted">{view.title}</div>
                </td>
                <td>
                  <StatusRibbon status={opp.status} label={opp.status.toUpperCase()} />
                </td>
                <td>{opp.genres.slice(0, 3).join(', ')}</td>
                <td className="tabular-num">{formatWordCount(opp.wordCount)}</td>
                <td className="tabular-num">{formatFee(opp.fee)}</td>
                <td>{opp.simultaneousSubmissions}</td>
                <td>
                  <Badge tone={opp.verificationStatus === 'verified' ? 'ok' : 'warn'} stamp>
                    {opp.verificationStatus}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
