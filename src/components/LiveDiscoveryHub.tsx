/**
 * Live Federated OAW Publisher Node Discovery & Custom Opportunity Intake Hub.
 *
 * Mounted directly inside the Discovery workspace so writers and hackathon
 * judges can:
 *   1. Query decentralized HTTPS Open Agentic Web Publisher Nodes live after
 *      explicit consent (with SHA-256 provenance & Profile 0.2 manifest checks).
 *   2. Paste official guidelines from ANY real literary magazine in the world,
 *      extract structured constraints + verbatim excerpts locally in-browser,
 *      and persist them to their local catalog.
 */

import { useState } from 'react';
import type { Opportunity } from '../domain/opportunity';
import { validateOpportunity } from '../domain/validation';
import {
  DEFAULT_FEDERATED_NODE_PRESETS,
  normalizePublisherNodeOrigin,
  queryFederatedPublisherNode,
  validateOfficialSubmissionUrl,
} from '../federation/federatedQuery';
import type { FederatedNodeQueryResult, FederatedOpportunityRecord } from '../federation/types';
import {
  buildCustomOpportunity,
  extractGuidelinesFromText,
  type ExtractedGuidelineDraft,
} from '../customCatalog/guidelineExtractor';
import { parseCustomCatalogImport, serializeCustomCatalogBundle } from '../customCatalog/storage';
import { useI18n } from '../i18n/I18nContext';
import { formatDeadline, formatFee, formatWordCount } from './format';

interface LiveDiscoveryHubProps {
  readonly liveRecords: readonly FederatedOpportunityRecord[];
  readonly customOpportunities: readonly Opportunity[];
  readonly reservedIds: ReadonlySet<string>;
  readonly onLiveResults: (results: readonly FederatedNodeQueryResult[]) => void;
  readonly onClearLive: () => void;
  readonly onInspectLiveOpportunity: (opportunityId: string) => void;
  readonly onAddCustomOpportunity: (opportunity: Opportunity) => void;
  readonly onImportCustomOpportunities: (opportunities: readonly Opportunity[]) => void;
  readonly onDeleteCustomOpportunity: (opportunityId: string) => void;
}

type HubTab = 'nodes' | 'custom';

export function LiveDiscoveryHub({
  liveRecords,
  customOpportunities,
  reservedIds,
  onLiveResults,
  onClearLive,
  onInspectLiveOpportunity,
  onAddCustomOpportunity,
  onImportCustomOpportunities,
  onDeleteCustomOpportunity,
}: LiveDiscoveryHubProps): React.ReactElement {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<HubTab>('nodes');

  // --- Live OAW Node state ---
  const [selectedOrigins, setSelectedOrigins] = useState<readonly string[]>(() =>
    DEFAULT_FEDERATED_NODE_PRESETS.map((preset) => preset.originUrl),
  );
  const [customOrigins, setCustomOrigins] = useState<readonly string[]>([]);
  const [customNodeInput, setCustomNodeInput] = useState('');
  const [nodeInputError, setNodeInputError] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [querying, setQuerying] = useState(false);
  const [queryResults, setQueryResults] = useState<readonly FederatedNodeQueryResult[]>([]);

  // --- Custom Opportunity Intake state ---
  const [publisher, setPublisher] = useState('');
  const [title, setTitle] = useState('');
  const [officialUrl, setOfficialUrl] = useState('');
  const [guidelinesText, setGuidelinesText] = useState('');
  const [extracted, setExtracted] = useState<ExtractedGuidelineDraft | null>(null);
  const [intakeMessage, setIntakeMessage] = useState<{
    readonly kind: 'ok' | 'error';
    readonly text: string;
  } | null>(null);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [exportPreview, setExportPreview] = useState<string | null>(null);

  const toggleOrigin = (originUrl: string) => {
    setSelectedOrigins((prev) =>
      prev.includes(originUrl) ? prev.filter((o) => o !== originUrl) : [...prev, originUrl],
    );
    setConsentChecked(false);
  };

  const handleAddNodeOrigin = () => {
    const normalized = normalizePublisherNodeOrigin(customNodeInput);
    if (!normalized.ok) {
      setNodeInputError(normalized.error);
      return;
    }
    setNodeInputError(null);
    if (
      !customOrigins.includes(normalized.origin) &&
      !DEFAULT_FEDERATED_NODE_PRESETS.some((p) => p.originUrl === normalized.origin)
    ) {
      setCustomOrigins((prev) => [...prev, normalized.origin]);
    }
    if (!selectedOrigins.includes(normalized.origin)) {
      setSelectedOrigins((prev) => [...prev, normalized.origin]);
    }
    setConsentChecked(false);
    setCustomNodeInput('');
  };

  const handleQuerySelectedNodes = async () => {
    if (!consentChecked || selectedOrigins.length === 0 || querying) return;
    setQuerying(true);
    try {
      const results = await Promise.all(
        selectedOrigins.map((origin) => queryFederatedPublisherNode(origin)),
      );
      setQueryResults(results);
      onLiveResults(results);
    } finally {
      setQuerying(false);
    }
  };

  const handleExtractGuidelines = () => {
    if (guidelinesText.trim() === '') return;
    const draft = extractGuidelinesFromText(guidelinesText, officialUrl.trim());
    setExtracted(draft);
    setIntakeMessage(null);
  };

  const handleSaveCustom = () => {
    const trimmedUrl = officialUrl.trim();
    const urlCheck = validateOfficialSubmissionUrl(trimmedUrl);
    if (publisher.trim() === '' || title.trim() === '' || !urlCheck.ok) {
      setIntakeMessage({
        kind: 'error',
        text:
          !urlCheck.ok && publisher.trim() !== '' && title.trim() !== ''
            ? urlCheck.error
            : t('liveHub.errorRequiredFields'),
      });
      return;
    }
    const draft = extracted ?? extractGuidelinesFromText(guidelinesText, urlCheck.href);
    const candidate = buildCustomOpportunity({
      publisher,
      title,
      officialSubmissionUrl: urlCheck.href,
      opportunityType: 'magazine',
      status: draft.status,
      genres: draft.genres,
      wordCount: draft.wordCount,
      fee: draft.fee,
      simultaneousSubmissions: draft.simultaneousSubmissions,
      previouslyPublished: draft.previouslyPublished,
      aiPolicy: draft.aiPolicy,
      deadline: draft.deadline,
      rightsSummary: '',
      submissionRequirementsSummary:
        guidelinesText.trim().slice(0, 320) ||
        `${publisher.trim()} — official submission guidelines.`,
      excerpts: draft.excerpts,
    });
    const validation = validateOpportunity(candidate);
    if (!validation.ok) {
      setIntakeMessage({
        kind: 'error',
        text: validation.errors.map((e) => `${e.path}: ${e.message}`).join('; '),
      });
      return;
    }
    onAddCustomOpportunity(validation.value);
    setPublisher('');
    setTitle('');
    setOfficialUrl('');
    setGuidelinesText('');
    setExtracted(null);
    setIntakeMessage({ kind: 'ok', text: t('liveHub.saveSuccess') });
  };

  const handleImportJson = () => {
    const parsed = parseCustomCatalogImport(importJson, reservedIds);
    if (!parsed.ok) {
      setIntakeMessage({ kind: 'error', text: parsed.error });
      return;
    }
    onImportCustomOpportunities(parsed.opportunities);
    setImportJson('');
    setShowImportBox(false);
    setIntakeMessage({ kind: 'ok', text: t('liveHub.importSuccess') });
  };

  return (
    <section className="live-hub" aria-labelledby="live-hub-title" data-testid="live-discovery-hub">
      <div className="live-hub__header">
        <div className="live-hub__heading">
          <span className="live-hub__kicker">{t('liveHub.kicker')}</span>
          <h2 id="live-hub-title" className="live-hub__title">
            {t('liveHub.title')}
          </h2>
          <p className="live-hub__subtitle">{t('liveHub.subtitle')}</p>
        </div>
        <div className="live-hub__header-actions">
          <button
            type="button"
            className={`btn ${open ? 'btn--ghost' : 'btn--primary'}`}
            onClick={() => setOpen((v) => !v)}
            data-testid="live-hub-toggle"
          >
            {open ? t('liveHub.closeBtn') : t('liveHub.openBtn')}
          </button>
        </div>
      </div>

      {open && (
        <div className="live-hub__body">
          <div className="live-hub__tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'nodes'}
              className={`live-hub__tab${tab === 'nodes' ? ' live-hub__tab--active' : ''}`}
              onClick={() => setTab('nodes')}
              data-testid="live-hub-tab-nodes"
            >
              {t('liveHub.tabNodes')} ({liveRecords.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'custom'}
              className={`live-hub__tab${tab === 'custom' ? ' live-hub__tab--active' : ''}`}
              onClick={() => setTab('custom')}
              data-testid="live-hub-tab-custom"
            >
              {t('liveHub.tabCustom')} ({customOpportunities.length})
            </button>
          </div>

          {tab === 'nodes' && (
            <div className="live-hub__panel" data-testid="live-hub-nodes-panel">
              <p className="live-hub__intro">{t('liveHub.nodesIntro')}</p>

              <div className="live-hub__node-list">
                {DEFAULT_FEDERATED_NODE_PRESETS.map((preset) => (
                  <label key={preset.id} className="live-hub__node-item">
                    <input
                      type="checkbox"
                      checked={selectedOrigins.includes(preset.originUrl)}
                      onChange={() => toggleOrigin(preset.originUrl)}
                      data-testid={`live-node-checkbox-${preset.id}`}
                    />
                    <span className="live-hub__node-meta">
                      <strong>{locale === 'zh-CN' ? preset.labelZh : preset.labelEn}</strong>
                      <code>{preset.originUrl}</code>
                    </span>
                  </label>
                ))}
                {customOrigins.map((origin) => (
                  <label key={origin} className="live-hub__node-item">
                    <input
                      type="checkbox"
                      checked={selectedOrigins.includes(origin)}
                      onChange={() => toggleOrigin(origin)}
                    />
                    <span className="live-hub__node-meta">
                      <strong>Custom OAW Node</strong>
                      <code>{origin}</code>
                    </span>
                  </label>
                ))}
              </div>

              <div className="live-hub__add-node-row">
                <input
                  type="url"
                  value={customNodeInput}
                  onChange={(e) => setCustomNodeInput(e.currentTarget.value)}
                  placeholder={t('liveHub.customNodePlaceholder')}
                  data-testid="live-node-custom-url"
                />
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleAddNodeOrigin}
                  data-testid="live-node-add-btn"
                >
                  {t('liveHub.addNodeBtn')}
                </button>
              </div>
              {nodeInputError !== null && (
                <p className="live-hub__error" role="alert">
                  {nodeInputError}
                </p>
              )}

              <label className="live-hub__consent">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.currentTarget.checked)}
                  data-testid="live-node-consent-checkbox"
                />
                <span>{t('liveHub.consentLabel')}</span>
              </label>

              <div className="live-hub__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!consentChecked || selectedOrigins.length === 0 || querying}
                  onClick={() => void handleQuerySelectedNodes()}
                  data-testid="live-node-query-btn"
                >
                  {querying ? t('liveHub.queryingBtn') : t('liveHub.queryBtn')}
                </button>
                {liveRecords.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setQueryResults([]);
                      onClearLive();
                    }}
                  >
                    {t('liveHub.clearLiveBtn')}
                  </button>
                )}
              </div>

              {queryResults.length > 0 && (
                <ul className="live-hub__results" data-testid="live-node-results">
                  {queryResults.map((res) => (
                    <li
                      key={res.ok ? res.record.nodeOrigin : res.nodeOrigin}
                      className={`live-hub__result-item live-hub__result-item--${res.ok ? 'ok' : 'fail'}`}
                    >
                      <div className="live-hub__result-head">
                        <span className={`badge ${res.ok ? 'badge--ok' : 'badge--danger'}`}>
                          {res.ok ? t('liveHub.nodeStatusOk') : t('liveHub.nodeStatusFail')}
                        </span>
                        <code>{res.ok ? res.record.nodeOrigin : res.nodeOrigin}</code>
                        <span className="live-hub__latency tabular-num">
                          {res.ok ? res.record.latencyMs : res.latencyMs}ms
                        </span>
                      </div>
                      {res.ok ? (
                        <div className="live-hub__result-detail">
                          <span>
                            <strong>{res.record.opportunity.publisher}</strong> ·{' '}
                            <code>sha256:{res.record.provenance.sha256.slice(0, 12)}</code> ·{' '}
                            <code>{res.record.networkName}</code>
                          </span>
                          <button
                            type="button"
                            className="btn btn--ghost live-hub__inspect-btn"
                            onClick={() => onInspectLiveOpportunity(res.record.opportunity.id)}
                          >
                            {t('liveHub.inspectNodeBtn')}
                          </button>
                        </div>
                      ) : (
                        <p className="live-hub__error">{res.error}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'custom' && (
            <div className="live-hub__panel" data-testid="live-hub-custom-panel">
              <p className="live-hub__intro">{t('liveHub.customIntro')}</p>

              <div className="live-hub__form-grid">
                <label className="live-hub__field">
                  <span>{t('liveHub.publisherLabel')}</span>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.currentTarget.value)}
                    placeholder={t('liveHub.publisherPlaceholder')}
                    data-testid="custom-publisher-input"
                  />
                </label>
                <label className="live-hub__field">
                  <span>{t('liveHub.titleLabel')}</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.currentTarget.value)}
                    placeholder={t('liveHub.titlePlaceholder')}
                    data-testid="custom-title-input"
                  />
                </label>
                <label className="live-hub__field live-hub__field--full">
                  <span>{t('liveHub.urlLabel')}</span>
                  <input
                    type="url"
                    value={officialUrl}
                    onChange={(e) => setOfficialUrl(e.currentTarget.value)}
                    placeholder={t('liveHub.urlPlaceholder')}
                    data-testid="custom-url-input"
                  />
                </label>
                <label className="live-hub__field live-hub__field--full">
                  <span>{t('liveHub.guidelinesLabel')}</span>
                  <textarea
                    rows={4}
                    value={guidelinesText}
                    onChange={(e) => setGuidelinesText(e.currentTarget.value)}
                    placeholder={t('liveHub.guidelinesPlaceholder')}
                    data-testid="custom-guidelines-textarea"
                  />
                </label>
              </div>

              <div className="live-hub__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleExtractGuidelines}
                  disabled={guidelinesText.trim() === ''}
                  data-testid="custom-extract-btn"
                >
                  {t('liveHub.extractBtn')}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleSaveCustom}
                  data-testid="custom-save-btn"
                >
                  {t('liveHub.saveBtn')}
                </button>
                {customOpportunities.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() =>
                      setExportPreview((prev) =>
                        prev === null ? serializeCustomCatalogBundle(customOpportunities) : null,
                      )
                    }
                  >
                    {t('liveHub.exportJsonBtn')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setShowImportBox((v) => !v)}
                >
                  {t('liveHub.importJsonBtn')}
                </button>
              </div>

              {extracted !== null && (
                <div className="live-hub__extracted" data-testid="custom-extracted-preview">
                  <strong>
                    {t('liveHub.extractedSummaryPrefix')} {extracted.detectedFieldCount}{' '}
                    {t('liveHub.extractedSummarySuffix')}
                  </strong>
                  <dl className="live-hub__extracted-grid">
                    <div>
                      <dt>{t('field.wordCount')}</dt>
                      <dd>{formatWordCount(extracted.wordCount, locale)}</dd>
                    </div>
                    <div>
                      <dt>{t('field.fee')}</dt>
                      <dd>{formatFee(extracted.fee, locale)}</dd>
                    </div>
                    <div>
                      <dt>{t('field.deadline')}</dt>
                      <dd>{formatDeadline(extracted.deadline, locale)}</dd>
                    </div>
                    <div>
                      <dt>{t('field.simultaneous')}</dt>
                      <dd>{extracted.simultaneousSubmissions}</dd>
                    </div>
                    <div>
                      <dt>{t('field.aiPolicy')}</dt>
                      <dd>{extracted.aiPolicy.status}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {intakeMessage !== null && (
                <p
                  className={intakeMessage.kind === 'ok' ? 'live-hub__success' : 'live-hub__error'}
                  role={intakeMessage.kind === 'error' ? 'alert' : 'status'}
                >
                  {intakeMessage.text}
                </p>
              )}

              {showImportBox && (
                <div className="live-hub__import-box">
                  <textarea
                    rows={4}
                    value={importJson}
                    onChange={(e) => setImportJson(e.currentTarget.value)}
                    placeholder={t('liveHub.importPlaceholder')}
                  />
                  <button type="button" className="btn btn--primary" onClick={handleImportJson}>
                    {t('liveHub.importApplyBtn')}
                  </button>
                </div>
              )}

              {exportPreview !== null && (
                <pre className="live-hub__export-preview">{exportPreview}</pre>
              )}

              {customOpportunities.length > 0 && (
                <div className="live-hub__saved-list" data-testid="custom-saved-list">
                  <p className="live-hub__saved-heading">
                    {t('liveHub.savedCountPrefix')} <strong>{customOpportunities.length}</strong>
                  </p>
                  <ul>
                    {customOpportunities.map((opp) => (
                      <li key={opp.id} className="live-hub__saved-item">
                        <span>
                          <strong>{opp.publisher}</strong> — {opp.title}
                        </span>
                        <button
                          type="button"
                          className="btn btn--ghost live-hub__delete-btn"
                          onClick={() => onDeleteCustomOpportunity(opp.id)}
                          data-testid={`custom-delete-${opp.id}`}
                        >
                          {t('liveHub.deleteBtn')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
