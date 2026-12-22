/**
 * Atelier Press — Collapsible Studio Overview & Visual Telemetry Strip.
 *
 * Surfaces live literary catalog posture (open markets, fee-free count,
 * verified guidelines, active local submissions) paired with crisp pure-SVG
 * DonutChart and HorizontalBarChart visualizations.
 */

import { useMemo, useState } from 'react';
import { DonutChart } from '../../design-system/charts/DonutChart';
import { HorizontalBarChart } from '../../design-system/charts/HorizontalBarChart';
import type { BarDatum, DonutSegment } from '../../design-system/charts/types';
import { Icon } from '../../design-system/icons/Icon';
import { MetricTile } from '../../design-system/primitives/MetricTile';
import { useTheme } from '../../design-system/theme/ThemeContext';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import type { TrackerState } from '../../tracker/types';
import { EditorialVisualAtlasPanel } from './EditorialVisualAtlasPanel';

export interface StudioOverviewStripProps {
  readonly opportunities: readonly Opportunity[];
  readonly trackerState: TrackerState;
}

export function StudioOverviewStrip({
  opportunities,
  trackerState,
}: StudioOverviewStripProps): React.ReactElement {
  const { locale, t } = useI18n();
  const { preferences, setShowOverviewStrip } = useTheme();
  const [showAtlas, setShowAtlas] = useState(false);
  const isZh = locale === 'zh-CN';

  const metrics = useMemo(() => {
    const openCount = opportunities.filter((o) => o.status === 'open').length;
    const feeFreeOpen = opportunities.filter(
      (o) => o.status === 'open' && o.fee.kind === 'known' && o.fee.amount === 0,
    ).length;
    const verifiedCount = opportunities.filter((o) => o.verificationStatus === 'verified').length;
    const reviewCount = opportunities.filter((o) => o.verificationStatus === 'needs_review').length;
    const staleCount = opportunities.filter(
      (o) => o.verificationStatus === 'stale' || o.verificationStatus === 'disputed',
    ).length;
    const activeSubs = trackerState.submissions.filter(
      (s) => s.status === 'submitted' || s.status === 'under_review' || s.status === 'shortlisted',
    ).length;

    const genreCounts = new Map<string, number>();
    for (const opp of opportunities) {
      for (const g of opp.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }
    const topGenres: BarDatum[] = [...genreCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([genre, count], idx) => ({
        id: genre,
        label: genre,
        value: count,
        tone: idx === 0 ? 'accent' : idx === 1 ? 'brass' : idx === 2 ? 'ok' : 'info',
      }));

    const verificationSegments: DonutSegment[] = [
      { id: 'verified', label: isZh ? '已核验' : 'Verified', value: verifiedCount, tone: 'ok' },
      { id: 'review', label: isZh ? '待复核' : 'Needs Review', value: reviewCount, tone: 'warn' },
      {
        id: 'stale',
        label: isZh ? '过期/争议' : 'Stale/Disputed',
        value: staleCount,
        tone: 'danger',
      },
    ];

    return {
      total: opportunities.length,
      openCount,
      feeFreeOpen,
      verifiedCount,
      activeSubs,
      topGenres,
      verificationSegments,
    };
  }, [opportunities, trackerState.submissions, isZh]);

  return (
    <section className="studio-overview" data-testid="studio-overview-strip">
      <div className="studio-overview__bar">
        <span className="ds-eyebrow">
          <Icon name="sparkles" size={13} />
          <span>{t('studio.overviewHeading')}</span>
        </span>
        <div className="studio-overview__actions">
          {preferences.showOverviewStrip && (
            <button
              type="button"
              className="studio-overview__toggle"
              onClick={() => setShowAtlas((prev) => !prev)}
              aria-expanded={showAtlas}
              data-testid="overview-atlas-toggle"
            >
              {showAtlas
                ? isZh
                  ? '收起截稿热力图'
                  : 'Hide Cadence Atlas'
                : isZh
                  ? '展开截稿热力图'
                  : 'Show Cadence Atlas'}
            </button>
          )}
          <button
            type="button"
            className="studio-overview__toggle"
            onClick={() => setShowOverviewStrip(!preferences.showOverviewStrip)}
            aria-expanded={preferences.showOverviewStrip}
            data-testid="overview-strip-toggle"
          >
            {preferences.showOverviewStrip
              ? t('studio.overviewToggleHide')
              : t('studio.overviewToggleShow')}
          </button>
        </div>
      </div>

      {preferences.showOverviewStrip && (
        <div className="studio-overview__grid">
          <div className="studio-overview__kpis">
            <MetricTile
              label={t('studio.overviewOpenMarkets')}
              value={metrics.openCount}
              subtitle={`/ ${metrics.total} ${isZh ? '家目录刊物' : 'catalog markets'}`}
              icon="compass"
              accent="accent"
            />
            <MetricTile
              label={t('studio.overviewFeeFree')}
              value={metrics.feeFreeOpen}
              subtitle={isZh ? '官方确认 $0 审稿费' : 'Confirmed $0 reading fee'}
              icon="verified"
              accent="ok"
            />
            <MetricTile
              label={t('studio.overviewVerified')}
              value={metrics.verifiedCount}
              subtitle={`${Math.round((metrics.verifiedCount / Math.max(1, metrics.total)) * 100)}% ${isZh ? '有官方引文支撑' : 'evidence-backed'}`}
              icon="shield-audit"
              accent="brass"
            />
            <MetricTile
              label={t('studio.overviewActiveSubs')}
              value={metrics.activeSubs}
              subtitle={t('studio.overviewActiveSubsSub')}
              icon="bookmark"
              accent="default"
            />
          </div>

          <div className="studio-overview__viz-card">
            <h3 className="studio-overview__viz-title">{t('studio.overviewVerificationDist')}</h3>
            <DonutChart
              segments={metrics.verificationSegments}
              centerValue={metrics.total}
              centerLabel={isZh ? '刊物' : 'Markets'}
              size={118}
              thickness={13}
              ariaLabel={t('studio.overviewVerificationDist')}
            />
          </div>

          <div className="studio-overview__viz-card">
            <h3 className="studio-overview__viz-title">{t('studio.overviewGenreDist')}</h3>
            <HorizontalBarChart
              items={metrics.topGenres}
              maxOverride={metrics.total}
              ariaLabel={t('studio.overviewGenreDist')}
            />
          </div>
        </div>
      )}

      {preferences.showOverviewStrip && showAtlas && (
        <EditorialVisualAtlasPanel opportunities={opportunities} />
      )}
    </section>
  );
}
