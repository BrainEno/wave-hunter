/**
 * Catalog-wide Literary Rights Comparison Matrix with risk-tier filter.
 */

import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { MessageKey } from '../../i18n/messages';
import type { RightsComparisonRow, RightsRiskLevel } from '../../rights/types';

interface RightsComparisonMatrixProps {
  readonly rows: readonly RightsComparisonRow[];
  readonly selectedOpportunityId: string;
  readonly onSelectOpportunity: (id: string) => void;
}

function tierBadgeClass(tier: RightsRiskLevel): string {
  switch (tier) {
    case 'author_friendly':
      return 'badge badge--open';
    case 'high_caution':
      return 'badge badge--closed';
    case 'standard_caution':
      return 'badge badge--review';
    case 'unknown_unverified':
      return 'badge badge--unknown';
  }
}

function tierMessageKey(tier: RightsRiskLevel): MessageKey {
  switch (tier) {
    case 'author_friendly':
      return 'rights.tier.author_friendly';
    case 'high_caution':
      return 'rights.tier.high_caution';
    case 'standard_caution':
      return 'rights.tier.review_carefully';
    case 'unknown_unverified':
      return 'rights.tier.unknown';
  }
}

export function RightsComparisonMatrix({
  rows,
  selectedOpportunityId,
  onSelectOpportunity,
}: RightsComparisonMatrixProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';
  const [tierFilter, setTierFilter] = useState<'all' | RightsRiskLevel>('all');

  const filtered = useMemo(
    () => (tierFilter === 'all' ? rows : rows.filter((r) => r.overallRisk === tierFilter)),
    [rows, tierFilter],
  );

  return (
    <section className="subpanel" data-testid="rights-matrix-card">
      <div className="subpanel__head">
        <h3>{t('rights.matrixHeading')}</h3>
        <label className="field field--inline">
          <span className="field__label">{t('rights.filterRiskLabel')}</span>
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.currentTarget.value as 'all' | RightsRiskLevel)}
            data-testid="rights-tier-filter"
          >
            <option value="all">{t('rights.filterAll')}</option>
            <option value="author_friendly">{t('rights.tier.author_friendly')}</option>
            <option value="standard_caution">{t('rights.tier.review_carefully')}</option>
            <option value="high_caution">{t('rights.tier.high_caution')}</option>
            <option value="unknown_unverified">{t('rights.tier.unknown')}</option>
          </select>
        </label>
      </div>

      <div className="table-scroll">
        <table className="data-table" data-testid="rights-matrix-table">
          <thead>
            <tr>
              <th>{t('rights.colPublisher')}</th>
              <th>{t('rights.colTier')}</th>
              <th>{t('rights.colScope')}</th>
              <th>{t('rights.colReversion')}</th>
              <th>{isZh ? '友好 / 提示 / 红旗' : 'Friendly / Caution / Red'}</th>
              <th>{isZh ? '未明示维度' : 'Unstated'}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const selected = row.opportunityId === selectedOpportunityId;
              return (
                <tr
                  key={row.opportunityId}
                  className={selected ? 'row--selected' : ''}
                  onClick={() => onSelectOpportunity(row.opportunityId)}
                  data-testid={`rights-row-${row.opportunityId}`}
                >
                  <td>
                    <strong>{row.publisher}</strong>
                    <div className="muted">{row.title}</div>
                  </td>
                  <td>
                    <span className={tierBadgeClass(row.overallRisk)}>
                      {t(tierMessageKey(row.overallRisk))}
                    </span>
                  </td>
                  <td>
                    {isZh ? '版权归作者：' : 'Author copyright: '}
                    {row.copyrightRetained}
                  </td>
                  <td>{row.exclusivityPeriodLabel ?? (isZh ? '未明示' : 'Unstated')}</td>
                  <td>
                    {row.friendlyCount} / {row.cautionCount} / {row.redFlagCount}
                  </td>
                  <td>{row.unstatedCount}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
