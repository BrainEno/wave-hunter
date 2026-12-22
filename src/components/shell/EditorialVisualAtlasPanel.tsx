/**
 * Atelier Press — Editorial Visual Atlas & Cadence Panel
 *
 * Displays live real-catalog visualizations inside an expandable editorial
 * panel: 12-month Deadline Calendar Heatmap, Upcoming Deadline Timeline Strip,
 * Fee-Tier Distribution, Editorial Stat Band, and live 5-invariant Design
 * System Architectural Audit summary.
 */

import { useMemo } from 'react';
import { HorizontalBarChart } from '../../design-system/charts/HorizontalBarChart';
import { SubmissionCalendarHeatmap } from '../../design-system/charts/SubmissionCalendarHeatmap';
import { DeadlineTimelineStrip } from '../../design-system/patterns/DeadlineTimelineStrip';
import { EditorialStatBand } from '../../design-system/patterns/EditorialStatBand';
import { Badge } from '../../design-system/primitives/Badge';
import { runDesignSystemAudit } from '../../design-system/tokens/editorialAudit';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import {
  buildDeadlineHeatmapCells,
  buildDeadlineTimelineItems,
  buildEditorialStatBandItems,
  buildFeeTierDistribution,
} from '../discovery/catalogEditorialMetrics';

export interface EditorialVisualAtlasPanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly referenceIso?: string;
}

export function EditorialVisualAtlasPanel({
  opportunities,
  referenceIso = '2026-12-22T00:00:00Z',
}: EditorialVisualAtlasPanelProps): React.ReactElement {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';

  const heatmapCells = useMemo(
    () => buildDeadlineHeatmapCells(opportunities, locale),
    [opportunities, locale],
  );
  const timelineMilestones = useMemo(
    () => buildDeadlineTimelineItems(opportunities, referenceIso, 8),
    [opportunities, referenceIso],
  );
  const statBandItems = useMemo(
    () => buildEditorialStatBandItems(opportunities, locale),
    [opportunities, locale],
  );
  const feeDistribution = useMemo(
    () => buildFeeTierDistribution(opportunities, locale),
    [opportunities, locale],
  );
  const audit = useMemo(() => runDesignSystemAudit(), []);

  return (
    <div className="editorial-atlas" data-testid="editorial-visual-atlas">
      <EditorialStatBand items={statBandItems} testId="atlas-stat-band" />

      <div className="editorial-atlas__grid">
        <SubmissionCalendarHeatmap
          title={isZh ? '全年截稿月份热力图' : 'Annual Deadline Cadence Heatmap'}
          subtitle={
            isZh
              ? '按已知官方截稿月份统计当前目录分布'
              : 'Known official closing deadlines across calendar months'
          }
          cells={heatmapCells}
          columns={6}
          legendLowLabel={isZh ? '少' : 'Less'}
          legendHighLabel={isZh ? '多' : 'More'}
          testId="atlas-deadline-heatmap"
        />

        <div className="editorial-atlas__side">
          <div className="studio-overview__viz-card">
            <h3 className="studio-overview__viz-title">
              {isZh ? '审稿费结构分布' : 'Reading Fee Tier Breakdown'}
            </h3>
            <HorizontalBarChart
              items={feeDistribution}
              maxOverride={Math.max(1, opportunities.length)}
              ariaLabel={isZh ? '审稿费结构分布' : 'Reading Fee Tier Breakdown'}
            />
          </div>

          {timelineMilestones.length > 0 && (
            <div className="studio-overview__viz-card">
              <h3 className="studio-overview__viz-title">
                {isZh ? '近期截稿时间轴' : 'Upcoming Deadline Horizon'}
              </h3>
              <DeadlineTimelineStrip
                milestones={timelineMilestones}
                horizonDays={120}
                ariaLabel={isZh ? '近期截稿时间轴' : 'Upcoming Deadline Horizon'}
              />
            </div>
          )}

          <div className="studio-overview__viz-card" data-testid="atlas-design-audit-summary">
            <div className="editorial-atlas__audit-head">
              <h3 className="studio-overview__viz-title">
                {isZh ? 'Atelier Press 视觉与无障碍自检' : 'Atelier Press Integrity Audit'}
              </h3>
              <Badge tone={audit.passed ? 'ok' : 'danger'} stamp>
                {audit.passCount}/{audit.checks.length} PASS
              </Badge>
            </div>
            <ul className="editorial-atlas__audit-list">
              {audit.checks.slice(0, 4).map((check) => (
                <li key={check.id}>
                  <span>{isZh ? check.labelZh : check.labelEn}</span>
                  <code>{check.detail}</code>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
