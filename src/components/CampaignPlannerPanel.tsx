/**
 * Multi-Wave Submission Campaign & Actionable Packet Studio.
 *
 * Mounted inside the Scheduler workspace so writers can plan a conflict-aware
 * 3-Wave submission campaign across merged real, custom, and verified
 * non-synthetic live OAW markets, generate blind-review-aware English
 * Submission Packets, and safely log Wave 1 as planned (unsubmitted, unpaid)
 * entries into their local Submission Tracker.
 */

import { useMemo, useState } from 'react';
import { GENRES, type Genre } from '../domain/opportunity';
import {
  buildSubmissionCampaign,
  formatCampaignFeeLabel,
  type CampaignTarget,
  type CampaignWorkProfile,
} from '../campaign/campaignPlanner';
import { buildSubmissionPacket, type SubmissionPacket } from '../campaign/packetBuilder';
import type { CrossCatalogMergeResult } from '../campaign/sourceMerge';
import type { DemoCampaignSourceResult } from '../sandbox/demoSandbox';
import { buildWave1TrackerSync } from '../campaign/trackerSync';
import type { TrackerState, WorkAiDisclosure } from '../tracker/types';
import { useI18n } from '../i18n/I18nContext';

interface CampaignPlannerPanelProps {
  readonly mergedCandidates: CrossCatalogMergeResult;
  readonly demoCandidates?: DemoCampaignSourceResult;
  readonly isDemoSandbox?: boolean;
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

function parseStrictInt(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^-?\d+$/.test(trimmed)) return Number.NaN;
  return Number.parseInt(trimmed, 10);
}

function parseStrictDecimal(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function formatUsdDisplay(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

export function CampaignPlannerPanel({
  mergedCandidates,
  demoCandidates,
  isDemoSandbox = false,
  trackerState,
  onTrackerStateChange,
  defaultWordCount,
  asOfIso,
}: CampaignPlannerPanelProps): React.ReactElement {
  const activeOpportunities =
    isDemoSandbox && demoCandidates !== undefined
      ? demoCandidates.opportunities
      : mergedCandidates.opportunities;
  const activeSourceById =
    isDemoSandbox && demoCandidates !== undefined
      ? demoCandidates.sourceById
      : mergedCandidates.sourceById;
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
  const [aiDisclosure, setAiDisclosure] = useState<WorkAiDisclosure>('none');
  const [showExcluded, setShowExcluded] = useState(false);
  const [activePacket, setActivePacket] = useState<{
    readonly target: CampaignTarget;
    readonly packet: SubmissionPacket;
  } | null>(null);
  const [logBanner, setLogBanner] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const validSelectedWorkId = useMemo(
    () =>
      selectedWorkId !== '' && trackerState.works.some((w) => w.id === selectedWorkId)
        ? selectedWorkId
        : '',
    [selectedWorkId, trackerState.works],
  );

  const handleSelectTrackerWork = (workId: string) => {
    setSelectedWorkId(workId);
    setSyncError(null);
    const found = trackerState.works.find((w) => w.id === workId);
    if (found !== undefined) {
      setWorkTitle(found.title);
      setGenre(found.genre);
      setWordCountInput(String(found.wordCount));
      setPreviouslyPublished(found.previouslyPublished);
      setAiDisclosure(found.aiDisclosure);
    }
  };

  const workProfile = useMemo<CampaignWorkProfile>(
    () => ({
      ...(validSelectedWorkId !== '' ? { workId: validSelectedWorkId } : {}),
      title: workTitle.trim() || 'Untitled Work',
      genre,
      wordCount: parseStrictInt(wordCountInput),
      simultaneousAllowed,
      previouslyPublished,
      aiDisclosure,
      authorName,
      authorBio,
    }),
    [
      validSelectedWorkId,
      workTitle,
      genre,
      wordCountInput,
      simultaneousAllowed,
      previouslyPublished,
      aiDisclosure,
      authorName,
      authorBio,
    ],
  );

  const plan = useMemo(
    () =>
      buildSubmissionCampaign({
        work: workProfile,
        opportunities: activeOpportunities,
        sourceById: activeSourceById,
        trackerState,
        asOfIso,
        budgetUsd: parseStrictDecimal(budgetInput),
        maxWave1Size: parseStrictInt(maxWave1Input),
      }),
    [
      workProfile,
      activeOpportunities,
      activeSourceById,
      trackerState,
      asOfIso,
      budgetInput,
      maxWave1Input,
    ],
  );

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

  const canLogWave1 =
    plan.wave1.length > 0 && plan.inputErrors.length === 0 && plan.wave1Block === null;

  const handleLogWave1ToTracker = () => {
    if (!canLogWave1) return;
    setSyncError(null);
    const syncResult = buildWave1TrackerSync({
      plan,
      work: workProfile,
      trackerState,
      nowIso: new Date().toISOString(),
    });
    if (!syncResult.ok) {
      setSyncError(syncResult.error);
      setLogBanner(null);
      return;
    }
    if (validSelectedWorkId === '' && syncResult.targetWorkId !== '') {
      setSelectedWorkId(syncResult.targetWorkId);
    }
    if (syncResult.addedCount === 0) {
      setLogBanner(t('campaign.alreadyLoggedNote'));
      return;
    }
    onTrackerStateChange(syncResult.nextState);
    setLogBanner(`${t('campaign.loggedSuccess')} (+${syncResult.addedCount})`);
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
              {target.source === 'live_oaw_peer_attested' && (
                <span
                  className="badge badge--warn"
                  data-testid={`campaign-source-badge-${target.opportunity.id}`}
                >
                  {t('campaign.sourcePeerAttested')}
                </span>
              )}
              {target.source === 'custom_real' && (
                <span
                  className="badge badge--neutral"
                  data-testid={`campaign-source-badge-${target.opportunity.id}`}
                >
                  {t('campaign.sourceCustom')}
                </span>
              )}
              <p className="campaign-card__sub">{target.opportunity.title}</p>
              <p className="campaign-card__reason">
                {target.waveReason} ·{' '}
                <span className="tabular-num" data-testid={`campaign-fee-${target.opportunity.id}`}>
                  {formatCampaignFeeLabel(target.feeAssessment)}
                </span>
              </p>
              {target.warnings.length > 0 && (
                <ul className="campaign-card__warnings">
                  {target.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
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
          disabled={!canLogWave1}
          onClick={handleLogWave1ToTracker}
          data-testid="campaign-log-wave1-btn"
        >
          {t('campaign.logWave1Btn')} ({plan.wave1.length})
        </button>
      </div>

      <p className="studio-pro__notice" data-testid="campaign-source-summary">
        {isDemoSandbox ? (
          <>
            {t('campaign.sourceSummaryLabel')}: {activeOpportunities.length}{' '}
            {t('sandbox.fictionalFixturesLabel')} (0 real publishers)
          </>
        ) : (
          <>
            {t('campaign.sourceSummaryLabel')}: {mergedCandidates.counts.builtInReal}{' '}
            {t('campaign.sourceCurated')} + {mergedCandidates.counts.customReal}{' '}
            {t('campaign.sourceCustom')} + {mergedCandidates.counts.liveOawPeerAttested}{' '}
            {t('campaign.sourcePeerAttested')}
            {mergedCandidates.counts.excludedSyntheticLive > 0
              ? ` (${mergedCandidates.counts.excludedSyntheticLive} ${t('campaign.syntheticIsolatedNote')})`
              : ''}
          </>
        )}
      </p>

      {isDemoSandbox && (
        <p className="studio-pro__notice" role="status" data-testid="campaign-demo-sandbox-notice">
          {t('sandbox.campaignIsolationNotice')}
        </p>
      )}

      {!isDemoSandbox && mergedCandidates.counts.liveOawPeerAttested > 0 && (
        <p className="studio-pro__error" role="status" data-testid="campaign-peer-attested-notice">
          {t('campaign.peerAttestedTrustNotice')}
        </p>
      )}

      {activeOpportunities.length === 0 && (
        <p className="studio-pro__error" role="status" data-testid="campaign-empty-catalog">
          {t('campaign.emptyCatalog')}
        </p>
      )}

      {syncError !== null && (
        <p className="studio-pro__error" role="alert" data-testid="campaign-sync-error">
          {syncError}
        </p>
      )}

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
              value={validSelectedWorkId}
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
            min={1}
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
            step="0.01"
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
            max={20}
            value={maxWave1Input}
            onChange={(e) => setMaxWave1Input(e.currentTarget.value)}
            data-testid="campaign-maxwave-input"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('campaign.aiDisclosureLabel')}</span>
          <select
            value={aiDisclosure}
            onChange={(e) => setAiDisclosure(e.currentTarget.value as WorkAiDisclosure)}
            data-testid="campaign-ai-disclosure-select"
          >
            <option value="none">{t('campaign.aiNone')}</option>
            <option value="editing_only">{t('campaign.aiEditingOnly')}</option>
            <option value="assisted_drafting">{t('campaign.aiAssistedDrafting')}</option>
            <option value="unspecified">{t('campaign.aiUnspecified')}</option>
          </select>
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
            data-testid="campaign-simultaneous-checkbox"
          />
          <span>{t('campaign.simultaneousAllowed')}</span>
        </label>
        <label className="studio-pro__checkbox">
          <input
            type="checkbox"
            checked={previouslyPublished}
            onChange={(e) => setPreviouslyPublished(e.currentTarget.checked)}
            data-testid="campaign-reprint-checkbox"
          />
          <span>{t('campaign.previouslyPublished')}</span>
        </label>
      </div>

      {plan.inputErrors.length > 0 && (
        <div className="studio-pro__error" role="alert" data-testid="campaign-input-errors">
          <strong>{t('campaign.inputErrorHeading')}</strong>
          <ul>
            {plan.inputErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {plan.wave1Block !== null && (
        <div className="studio-pro__error" role="alert" data-testid="campaign-wave1-block-banner">
          <strong>{t('campaign.wave1BlockedHeading')}</strong>
          <p>{plan.wave1Block.detail}</p>
        </div>
      )}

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
          <strong className="tabular-num">{formatUsdDisplay(plan.wave1ConfirmedUsdFee)}</strong>
        </div>
        <div className="campaign-stat">
          <span>{t('campaign.statBudgetLeft')}</span>
          <strong className="tabular-num">{formatUsdDisplay(plan.remainingUsdBudget)}</strong>
        </div>
        {plan.unverifiedFeeCount > 0 && (
          <div className="campaign-stat">
            <span>{t('campaign.statUnverifiedFees')}</span>
            <strong className="tabular-num">{plan.unverifiedFeeCount}</strong>
          </div>
        )}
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
                <span className="badge badge--warn" data-testid="campaign-blind-badge">
                  {t('campaign.blindModeActive')}
                </span>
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
