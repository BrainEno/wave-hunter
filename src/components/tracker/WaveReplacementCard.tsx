/**
 * Wave Replacement Queue & Expected Response-Time Forecast card
 * inside the Local Submission Tracker.
 */

import { useMemo, useState } from 'react';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { buildWaveReplacementQueue, computeResponseForecast } from '../../tracker/forecaster';
import type { TrackerState } from '../../tracker/types';

interface WaveReplacementCardProps {
  readonly trackerState: TrackerState;
  readonly opportunities: readonly Opportunity[];
  readonly asOfIso: string;
}

export function WaveReplacementCard({
  trackerState,
  opportunities,
  asOfIso,
}: WaveReplacementCardProps): React.ReactElement {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';
  const [selectedWorkId, setSelectedWorkId] = useState<string>(trackerState.works[0]?.id ?? '');

  const activeWork = useMemo(
    () => trackerState.works.find((w) => w.id === selectedWorkId) ?? trackerState.works[0],
    [trackerState.works, selectedWorkId],
  );

  const replacementPlan = useMemo(
    () =>
      activeWork
        ? buildWaveReplacementQueue(activeWork, trackerState, opportunities, asOfIso, 5)
        : null,
    [activeWork, trackerState, opportunities, asOfIso],
  );

  const responseForecast = useMemo(
    () => computeResponseForecast(trackerState, asOfIso),
    [trackerState, asOfIso],
  );

  return (
    <section className="subpanel" data-testid="tracker-wave-replacement-card">
      <div className="subpanel__head">
        <h3>
          {isZh
            ? '下一波替补刊物推荐与审稿周期预测'
            : 'Next-Wave Replacement Queue & Response Forecast'}
        </h3>
        {trackerState.works.length > 0 && (
          <label className="field field--inline">
            <span className="field__label">{isZh ? '目标作品' : 'Work'}</span>
            <select
              value={activeWork?.id ?? ''}
              onChange={(e) => setSelectedWorkId(e.currentTarget.value)}
              data-testid="tracker-replacement-work-select"
            >
              {trackerState.works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.genre}, {w.wordCount}w)
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="analytics-split">
        <div>
          <h4>{isZh ? '推荐替补刊物（已排除已投及冲突刊物）' : 'Conflict-Free Next Markets'}</h4>
          {!replacementPlan || replacementPlan.candidates.length === 0 ? (
            <p className="muted">
              {isZh
                ? '登记作品后，系统将自动过滤已投稿件与一稿多投冲突，推荐下一批高匹配刊物。'
                : 'Register a work to compute conflict-free replacement markets ranked by fit, fee, and rights.'}
            </p>
          ) : (
            <ul className="compact-list" data-testid="tracker-replacement-list">
              {replacementPlan.candidates.map((cand) => (
                <li key={cand.opportunityId}>
                  <strong>{cand.publisher}</strong> — {cand.title}{' '}
                  <span className="badge badge--open">
                    {isZh ? `优先分 ${cand.priorityScore}` : `Score ${cand.priorityScore}`}
                  </span>
                  <div className="muted">
                    {(isZh ? cand.reasonsZh : cand.reasonsEn).join(' · ')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4>{isZh ? '在审稿件预计出结果时间' : 'Expected Response Windows'}</h4>
          {responseForecast.length === 0 ? (
            <p className="muted">
              {isZh
                ? '暂无在审投稿的回复时间预测。'
                : 'No active submissions with a recorded submission date.'}
            </p>
          ) : (
            <ul className="compact-list" data-testid="tracker-response-forecast">
              {responseForecast.map((item) => (
                <li key={item.submissionId}>
                  <strong>{item.publisherName}</strong> ({item.workTitle}) —{' '}
                  <span>{item.estimatedDecisionAt}</span>{' '}
                  <span className={item.isOverdue ? 'badge badge--closed' : 'badge badge--review'}>
                    {item.isOverdue
                      ? isZh
                        ? `已超期 ${Math.abs(item.daysRemaining)} 天`
                        : `Overdue ${Math.abs(item.daysRemaining)}d`
                      : isZh
                        ? `预计还需 ${item.daysRemaining} 天`
                        : `~${item.daysRemaining}d left`}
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
