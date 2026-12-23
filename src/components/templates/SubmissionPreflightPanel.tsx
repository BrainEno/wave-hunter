/**
 * Top-level Submission Pre-Flight Readiness Gate & Bilingual Correspondence Panel.
 */

import { useMemo, useState } from 'react';
import { RadarScoreCard } from '../../design-system/charts/RadarScoreCard';
import { ProgressRing } from '../../design-system/primitives/ProgressRing';
import { scoreOpportunityFit } from '../../discovery/marketScore';
import { GENRES, type Genre, type Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { buildSubmissionPreflight } from '../../templates/preflight';
import type { TrackedWork, TrackerState } from '../../tracker/types';
import { BlindReadingFormatCard } from './BlindReadingFormatCard';
import { CorrespondenceBuilderCard } from './CorrespondenceBuilderCard';

interface SubmissionPreflightPanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly trackerState: TrackerState;
  readonly defaultWordCount: number | null;
  readonly asOfIso: string;
}

export function SubmissionPreflightPanel({
  opportunities,
  trackerState,
  defaultWordCount,
  asOfIso,
}: SubmissionPreflightPanelProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';

  const [selectedWorkId, setSelectedWorkId] = useState<string>(
    trackerState.works[0]?.id ?? '__custom__',
  );
  const [selectedOppId, setSelectedOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [customTitle, setCustomTitle] = useState('Untitled Story');
  const [customGenre, setCustomGenre] = useState<Genre>('fiction');
  const [customWords, setCustomWords] = useState<string>(
    defaultWordCount !== null ? String(defaultWordCount) : '2800',
  );

  const effectiveOpp = useMemo(
    () => opportunities.find((o) => o.id === selectedOppId) ?? opportunities[0],
    [opportunities, selectedOppId],
  );

  const oppMap = useMemo(() => new Map(opportunities.map((o) => [o.id, o])), [opportunities]);

  const activeWork: TrackedWork = useMemo(() => {
    const fromTracker = trackerState.works.find((w) => w.id === selectedWorkId);
    if (fromTracker) return fromTracker;
    const parsedWords = Number.parseInt(customWords, 10);
    const now = asOfIso;
    return {
      id: '__custom__',
      title: customTitle.trim() || 'Untitled Story',
      genre: customGenre,
      wordCount: Number.isInteger(parsedWords) && parsedWords > 0 ? parsedWords : 2800,
      language: 'en',
      previouslyPublished: false,
      aiDisclosure: 'none',
      createdAt: now,
      updatedAt: now,
    };
  }, [trackerState.works, selectedWorkId, customTitle, customGenre, customWords, asOfIso]);

  const report = useMemo(
    () =>
      effectiveOpp
        ? buildSubmissionPreflight(activeWork, effectiveOpp, trackerState, oppMap, asOfIso)
        : null,
    [activeWork, effectiveOpp, trackerState, oppMap, asOfIso],
  );

  const fitScore = useMemo(
    () => (effectiveOpp ? scoreOpportunityFit(activeWork, effectiveOpp) : null),
    [activeWork, effectiveOpp],
  );

  return (
    <section
      className="panel"
      aria-labelledby="preflight-heading"
      data-testid="submission-preflight-panel"
    >
      <header className="panel__head">
        <div>
          <h2 id="preflight-heading">{t('preflight.title')}</h2>
          <p className="panel__subtitle">{t('preflight.subtitle')}</p>
        </div>
      </header>

      <section className="subpanel" data-testid="preflight-gate-card">
        <h3>{t('preflight.checkerHeading')}</h3>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">{t('preflight.selectWork')}</span>
            <select
              value={
                trackerState.works.some((w) => w.id === selectedWorkId)
                  ? selectedWorkId
                  : '__custom__'
              }
              onChange={(e) => setSelectedWorkId(e.currentTarget.value)}
              data-testid="preflight-work-select"
            >
              <option value="__custom__">{t('preflight.customWorkOption')}</option>
              {trackerState.works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.genre}, {w.wordCount}w)
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('preflight.selectOpp')}</span>
            <select
              value={effectiveOpp?.id ?? ''}
              onChange={(e) => setSelectedOppId(e.currentTarget.value)}
              data-testid="preflight-opp-select"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.publisher} — {o.title}
                </option>
              ))}
            </select>
          </label>

          {activeWork.id === '__custom__' && (
            <>
              <label className="field">
                <span className="field__label">{t('preflight.workTitle')}</span>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.currentTarget.value)}
                  data-testid="preflight-custom-title"
                />
              </label>
              <label className="field">
                <span className="field__label">{t('preflight.genre')}</span>
                <select
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.currentTarget.value as Genre)}
                  data-testid="preflight-custom-genre"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">{t('preflight.wordCount')}</span>
                <input
                  type="number"
                  min={1}
                  max={500000}
                  value={customWords}
                  onChange={(e) => setCustomWords(e.currentTarget.value)}
                  data-testid="preflight-custom-words"
                />
              </label>
            </>
          )}
        </div>

        {report && (
          <div className="preflight-report" data-testid="preflight-report">
            <div className="preflight-report__banner">
              <span
                className={report.readyToSubmit ? 'badge badge--open' : 'badge badge--closed'}
                data-testid="preflight-verdict-badge"
              >
                {report.readyToSubmit ? t('preflight.readyBadge') : t('preflight.blockedBadge')}
              </span>
              <span className="muted">
                {t('preflight.summaryCounts')} {report.blockingCount} {t('preflight.blocking')} ·{' '}
                {report.warningCount} {t('preflight.warnings')} · {report.passingCount}{' '}
                {t('preflight.passing')}
              </span>
            </div>

            {fitScore && (
              <div className="preflight-fit-visual" data-testid="preflight-fit-radar">
                <div className="preflight-fit-visual__summary">
                  <ProgressRing
                    value={fitScore.totalScore}
                    max={100}
                    size={64}
                    tone={
                      fitScore.tier === 'strong_fit'
                        ? 'ok'
                        : fitScore.tier === 'viable_verify'
                          ? 'brass'
                          : 'danger'
                    }
                    label={isZh ? '7 因子适配度' : '7-factor market fit'}
                  />
                  <div>
                    <span className="ds-eyebrow">
                      {isZh ? '7 因子刊物适配画像' : '7-FACTOR MARKET FIT PROFILE'}
                    </span>
                    <p className="muted">
                      {fitScore.publisher} · {fitScore.totalScore}/100 ({fitScore.tier})
                    </p>
                  </div>
                </div>
                <RadarScoreCard
                  size={216}
                  ariaLabel={isZh ? '刊物 7 因子适配雷达图' : '7-factor market fit radar chart'}
                  axes={fitScore.factors.map((f) => ({
                    id: f.factorId,
                    label: isZh ? f.labelZh.slice(0, 4) : (f.labelEn.split(' ')[0] ?? f.factorId),
                    value: f.points,
                    max: f.maxPoints,
                  }))}
                />
              </div>
            )}

            <ul className="preflight-list">
              {report.items.map((item) => {
                const badgeClass =
                  item.severity === 'block'
                    ? 'badge badge--closed'
                    : item.severity === 'warn'
                      ? 'badge badge--unknown'
                      : 'badge badge--open';
                return (
                  <li key={item.id} className="preflight-item" data-testid={`preflight-${item.id}`}>
                    <div className="preflight-item__head">
                      <span className={badgeClass}>{item.severity.toUpperCase()}</span>
                      <strong>{isZh ? item.titleZh : item.titleEn}</strong>
                    </div>
                    <p className="muted">{isZh ? item.detailZh : item.detailEn}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <BlindReadingFormatCard work={activeWork} opportunities={opportunities} />

      {effectiveOpp && <CorrespondenceBuilderCard work={activeWork} opportunity={effectiveOpp} />}
    </section>
  );
}
