/**
 * Multi-Wave Submission Campaign & Actionable Packet Studio.
 *
 * Mounted inside the Scheduler workspace so writers can plan a conflict-aware
 * 3-Wave submission campaign across all active magazines (built-in real,
 * custom, or live OAW nodes), generate blind-reading-safe English Submission
 * Packets, and log Wave 1 directly into their local Submission Tracker.
 */

import { useMemo, useState } from 'react';
import { GENRES, type Genre, type Opportunity } from '../domain/opportunity';
import {
  buildSubmissionCampaign,
  type CampaignTarget,
  type CampaignWorkProfile,
} from '../campaign/campaignPlanner';
import { buildSubmissionPacket, type SubmissionPacket } from '../campaign/packetBuilder';
import type { SubmissionRecord, TrackerState, TrackedWork } from '../tracker/types';
import { useI18n } from '../i18n/I18nContext';

interface CampaignPlannerPanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly trackerState: TrackerState;
  readonly onTrackerStateChange: (next: TrackerState) => void;
  readonly defaultWordCount: number | null;
  readonly asOfIso: string;
}

function downloadMarkdown(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function CampaignPlannerPanel({
  opportunities,
  trackerState,
  onTrackerStateChange,
  defaultWordCount,
  asOfIso,
}: CampaignPlannerPanelProps): React.ReactElement {
  const { t } = useI18n();

  const [selectedWorkId, setSelectedWorkId] = useState<string>('');
  const [workTitle, setWorkTitle] = useState('Untitled Short Story');
  const [genre, setGenre] = useState<Genre>('fiction');
  const [wordCountInput, setWordCountInput] = useState(() =>
    defaultWordCount !== null ? String(defaultWordCount) : '3500',
  );
  const [budgetInput, setBudgetInput] = useState('15');
  const [maxWave1Input, setMaxWave1Input] = useState('4');
  const [authorName, setAuthorName] = useState('');
  const [authorBio, setAuthorBio] = useState('');
  const [simultaneousAllowed, setSimultaneousAllowed] = useState(true);
  const [previouslyPublished, setPreviouslyPublished] = useState(false);
  const [aiAssisted, setAiAssisted] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);
  const [activePacket, setActivePacket] = useState<{
    readonly target: CampaignTarget;
    readonly packet: SubmissionPacket;
  } | null>(null);
  const [logBanner, setLogBanner] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const handleSelectTrackerWork = (workId: string) => {
    setSelectedWorkId(workId);
    const found = trackerState.works.find((w) => w.id === workId);
    if (found !== undefined) {
      setWorkTitle(found.title);
      setGenre(found.genre);
      setWordCountInput(String(found.wordCount));
      setPreviouslyPublished(found.previouslyPublished);
      setAiAssisted(found.aiDisclosure === 'assisted_drafting');
    }
  };

  const workProfile = useMemo<CampaignWorkProfile>(() => {
    const parsedWc = Number.parseInt(wordCountInput, 10);
    return {
      ...(selectedWorkId !== '' ? { workId: selectedWorkId } : {}),
      title: workTitle.trim() || 'Untitled Work',
      genre,
      wordCount: Number.isFinite(parsedWc) && parsedWc > 0 ? parsedWc : 3500,
      simultaneousAllowed,
      previouslyPublished,
      aiAssisted,
      authorName,
      authorBio,
    };
  }, [
    selectedWorkId,
    workTitle,
    genre,
    wordCountInput,
    simultaneousAllowed,
    previouslyPublished,
    aiAssisted,
    authorName,
    authorBio,
  ]);

  const plan = useMemo(() => {
    const parsedBudget = Number(budgetInput);
    const parsedMaxWave = Number.parseInt(maxWave1Input, 10);
    return buildSubmissionCampaign({
      work: workProfile,
      opportunities,
      trackerState,
      asOfIso,
      budgetUsd: Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : 0,
      maxWave1Size: Number.isFinite(parsedMaxWave) && parsedMaxWave >= 1 ? parsedMaxWave : 4,
    });
  }, [workProfile, opportunities, trackerState, asOfIso, budgetInput, maxWave1Input]);

  const handleOpenPacket = (target: CampaignTarget) => {
    const packet = buildSubmissionPacket(target, workProfile);
    setActivePacket({ target, packet });
    setCopiedMsg(null);
  };

  const handleCopyText = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedMsg(label);
        window.setTimeout(() => setCopiedMsg(null), 1800);
      });
    }
  };

  const handleLogWave1ToTracker = () => {
    if (plan.wave1.length === 0) return;
    const nowIso = new Date().toISOString();
    let targetWorkId = selectedWorkId;
    let nextWorks: readonly TrackedWork[] = trackerState.works;

    if (targetWorkId === '') {
      const existingByTitle = trackerState.works.find(
        (w) => w.title.toLowerCase() === workProfile.title.toLowerCase(),
      );
      if (existingByTitle !== undefined) {
        targetWorkId = existingByTitle.id;
      } else {
        targetWorkId = `work-campaign-${Date.now()}`;
        const newWork: TrackedWork = {
          id: targetWorkId,
          title: workProfile.title,
          genre: workProfile.genre,
          wordCount: workProfile.wordCount,
          language: 'en',
          previouslyPublished: workProfile.previouslyPublished,
          aiDisclosure: workProfile.aiAssisted ? 'assisted_drafting' : 'none',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        nextWorks = [newWork, ...trackerState.works];
        setSelectedWorkId(targetWorkId);
      }
    }

    const existingKeys = new Set(
      trackerState.submissions.filter((s) => s.workId === targetWorkId).map((s) => s.opportunityId),
    );

    const newSubs: SubmissionRecord[] = [];
    for (const target of plan.wave1) {
      if (existingKeys.has(target.opportunity.id)) continue;
      newSubs.push({
        id: `sub-campaign-${target.opportunity.id}-${Date.now()}-${newSubs.length}`,
        workId: targetWorkId,
        opportunityId: target.opportunity.id,
        publisherName: target.opportunity.publisher,
        opportunityTitle: target.opportunity.title,
        officialUrl: target.opportunity.officialSubmissionUrl,
        status: 'planned',
        submittedAt: nowIso.slice(0, 10),
        ...(target.estimatedFeeUsd > 0
          ? { feePaidAmount: target.estimatedFeeUsd, feePaidCurrency: 'USD' }
          : {}),
        notes: `Wave 1 Campaign (Fit ${target.score.total}/100)`,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (newSubs.length === 0) {
      setLogBanner(t('campaign.alreadyLoggedNote'));
      return;
    }

    onTrackerStateChange({
      works: nextWorks,
      submissions: [...newSubs, ...trackerState.submissions],
    });
    setLogBanner(`${t('campaign.loggedSuccess')} (+${newSubs.length})`);
  };

  const renderWaveColumn = (
    title: string,
    targets: readonly CampaignTarget[],
    waveNum: 1 | 2 | 3,
  ) => (
    <div className="campaign-wave" data-testid={`campaign-wave-${waveNum}`}>
      <div className="campaign-wave__head">
        <h3>{title}</h3>
        <span className="badge badge--neutral tabular-num">{targets.length}</span>
      </div>
      {targets.length === 0 ? (
        <p className="campaign-wave__empty">{t('campaign.emptyWave')}</p>
      ) : (
        <ul className="campaign-wave__list">
          {targets.map((target) => (
            <li key={target.opportunity.id} className="campaign-card">
              <div className="campaign-card__top">
                <strong>{target.opportunity.publisher}</strong>
                <span className="badge badge--ok tabular-num">
                  {t('campaign.fitScore')} {target.score.total}
                </span>
              </div>
              <p className="campaign-card__sub">{target.opportunity.title}</p>
              <p className="campaign-card__reason">
                {target.waveReason} ·{' '}
                <span className="tabular-num">
                  {target.estimatedFeeUsd === 0 ? '$0' : `$${target.estimatedFeeUsd}`}
                </span>
              </p>
              <button
                type="button"
                className="btn btn--ghost campaign-card__btn"
                onClick={() => handleOpenPacket(target)}
                data-testid={`campaign-packet-btn-${target.opportunity.id}`}
              >
                {t('campaign.openPacketBtn')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section
      className="panel studio-pro-panel"
      aria-labelledby="campaign-studio-heading"
      data-testid="campaign-planner-panel"
    >
      <div className="studio-pro__header">
        <div>
          <span className="studio-pro__kicker">{t('campaign.kicker')}</span>
          <h2 id="campaign-studio-heading" className="studio-pro__title">
            {t('campaign.title')}
          </h2>
          <p className="studio-pro__subtitle">{t('campaign.subtitle')}</p>
        </div>
        <button
          type="button"
          className="btn btn--primary"
          disabled={plan.wave1.length === 0}
          onClick={handleLogWave1ToTracker}
          data-testid="campaign-log-wave1-btn"
        >
          {t('campaign.logWave1Btn')} ({plan.wave1.length})
        </button>
      </div>

      {logBanner !== null && (
        <p className="studio-pro__success" role="status" data-testid="campaign-log-banner">
          {logBanner}
        </p>
      )}

      <div className="studio-pro__form-grid">
        {trackerState.works.length > 0 && (
          <label className="studio-pro__field studio-pro__field--full">
            <span>{t('campaign.loadFromTracker')}</span>
            <select
              value={selectedWorkId}
              onChange={(e) => handleSelectTrackerWork(e.currentTarget.value)}
              data-testid="campaign-tracker-work-select"
            >
              <option value="">{t('campaign.customWorkOption')}</option>
              {trackerState.works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.genre}, {w.wordCount} words)
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="studio-pro__field">
          <span>{t('campaign.workTitleLabel')}</span>
          <input
            type="text"
            value={workTitle}
            onChange={(e) => setWorkTitle(e.currentTarget.value)}
            data-testid="campaign-work-title"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.genreLabel')}</span>
          <select
            value={genre}
            onChange={(e) => setGenre(e.currentTarget.value as Genre)}
            data-testid="campaign-genre-select"
          >
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.wordCountLabel')}</span>
          <input
            type="number"
            min={50}
            value={wordCountInput}
            onChange={(e) => setWordCountInput(e.currentTarget.value)}
            data-testid="campaign-wordcount-input"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.budgetLabel')}</span>
          <input
            type="number"
            min={0}
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.currentTarget.value)}
            data-testid="campaign-budget-input"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.maxWaveLabel')}</span>
          <input
            type="number"
            min={1}
            max={10}
            value={maxWave1Input}
            onChange={(e) => setMaxWave1Input(e.currentTarget.value)}
            data-testid="campaign-maxwave-input"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.authorNameLabel')}</span>
          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorName(e.currentTarget.value)}
            placeholder="e.g. Doro Lin"
            data-testid="campaign-author-name"
          />
        </label>

        <label className="studio-pro__field studio-pro__field--full">
          <span>{t('campaign.authorBioLabel')}</span>
          <input
            type="text"
            value={authorBio}
            onChange={(e) => setAuthorBio(e.currentTarget.value)}
            placeholder="Optional 2–3 sentence English literary bio for cover letters"
            data-testid="campaign-author-bio"
          />
        </label>
      </div>

      <div className="studio-pro__toggles">
        <label className="studio-pro__checkbox">
          <input
            type="checkbox"
            checked={simultaneousAllowed}
            onChange={(e) => setSimultaneousAllowed(e.currentTarget.checked)}
          />
          <span>{t('campaign.simultaneousAllowed')}</span>
        </label>
        <label className="studio-pro__checkbox">
          <input
            type="checkbox"
            checked={previouslyPublished}
            onChange={(e) => setPreviouslyPublished(e.currentTarget.checked)}
          />
          <span>{t('campaign.previouslyPublished')}</span>
        </label>
        <label className="studio-pro__checkbox">
          <input
            type="checkbox"
            checked={aiAssisted}
            onChange={(e) => setAiAssisted(e.currentTarget.checked)}
          />
          <span>{t('campaign.aiAssisted')}</span>
        </label>
      </div>

      <div className="campaign-stats" data-testid="campaign-stats">
        <div className="campaign-stat">
          <span>{t('campaign.statScreened')}</span>
          <strong className="tabular-num">{plan.totalScreened}</strong>
        </div>
        <div className="campaign-stat">
          <span>{t('campaign.statEligible')}</span>
          <strong className="tabular-num">{plan.eligibleCount}</strong>
        </div>
        <div className="campaign-stat">
          <span>{t('campaign.statWave1Fee')}</span>
          <strong className="tabular-num">${plan.wave1EstimatedFeeUsd}</strong>
        </div>
        <div className="campaign-stat">
          <span>{t('campaign.statBudgetLeft')}</span>
          <strong className="tabular-num">${plan.remainingBudgetUsd}</strong>
        </div>
      </div>

      <div className="campaign-waves-grid">
        {renderWaveColumn(t('campaign.wave1Title'), plan.wave1, 1)}
        {renderWaveColumn(t('campaign.wave2Title'), plan.wave2, 2)}
        {renderWaveColumn(t('campaign.wave3Title'), plan.wave3, 3)}
      </div>

      {activePacket !== null && (
        <div className="campaign-packet" data-testid="campaign-packet-drawer">
          <div className="campaign-packet__head">
            <div>
              <h3>
                {t('campaign.packetHeading')} — {activePacket.target.opportunity.publisher}
              </h3>
              {activePacket.packet.blindReadingDetected && (
                <span className="badge badge--warn">{t('campaign.blindModeActive')}</span>
              )}
            </div>
            <button type="button" className="btn btn--ghost" onClick={() => setActivePacket(null)}>
              {t('campaign.closePacket')}
            </button>
          </div>
          <div className="studio-pro__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => handleCopyText(activePacket.packet.coverLetterEn, 'cover')}
            >
              {copiedMsg === 'cover' ? t('nodeStudio.copied') : t('campaign.copyCoverLetter')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => handleCopyText(activePacket.packet.markdown, 'packet')}
            >
              {copiedMsg === 'packet' ? t('nodeStudio.copied') : t('campaign.copyPacket')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                downloadMarkdown(activePacket.packet.fileName, activePacket.packet.markdown)
              }
            >
              {t('campaign.downloadPacket')}
            </button>
          </div>
          <pre className="studio-pro__code" data-testid="campaign-packet-preview">
            {activePacket.packet.markdown}
          </pre>
        </div>
      )}

      {plan.excluded.length > 0 && (
        <div className="campaign-excluded">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setShowExcluded((v) => !v)}
            data-testid="campaign-excluded-toggle"
          >
            {t('campaign.excludedToggle')} ({plan.excluded.length})
          </button>
          {showExcluded && (
            <ul className="campaign-excluded__list" data-testid="campaign-excluded-list">
              {plan.excluded.map((ex) => (
                <li key={ex.opportunity.id} className="campaign-excluded__item">
                  <strong>{ex.opportunity.publisher}</strong>
                  <span className="badge badge--neutral">{ex.reasonCode}</span>
                  <span>{ex.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
