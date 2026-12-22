/**
 * Agent-Powered Literary Translation Hub.
 *
 * Makes user-agent translation a core selling point for non-English writers:
 * 1. Catalog Opportunity Translation:
 *    - Option A: One-click BYOK OpenAI-compatible router (HTTPS or localhost, memory-only key).
 *    - Option B: Universal External Agent Bridge (copy glossary-grounded prompt -> paste
 *      `wavehunter-opportunity-translation/v1` JSON -> strict fail-closed validation -> apply).
 * 2. External Submission Page Assistant:
 *    - Paste any external English publisher guidelines page (+ optional URL) to copy a
 *      glossary-grounded translation prompt or translate directly via the user's BYOK Agent.
 * 3. Canonical Literary Publishing Terminology Glossary (EN -> 简体中文).
 */

import { useEffect, useMemo, useState } from 'react';
import type { Opportunity } from '../domain/opportunity';
import { LITERARY_TRANSLATION_GLOSSARY } from '../i18n/glossary';
import { useI18n } from '../i18n/I18nContext';
import {
  buildAgentTranslationPrompt,
  buildExternalPageTranslationPrompt,
  callByokAgentForExternalGuidelines,
  callByokAgentForText,
  computeTextFingerprint,
  extractJsonObjectFromAgentReply,
  packageToTranslationEntry,
  validateOpportunityTranslationPackage,
} from '../i18n/translationBridge';

type TranslatorMode = 'catalog' | 'external';

interface AgentTranslatorPanelProps {
  readonly opportunities: readonly Opportunity[];
  readonly initialOpportunityId?: string | undefined;
}

export function AgentTranslatorPanel({
  opportunities,
  initialOpportunityId,
}: AgentTranslatorPanelProps): React.ReactElement {
  const {
    locale,
    t,
    userTranslations,
    saveAgentTranslation,
    removeAgentTranslation,
    clearAgentTranslations,
    getLocalizedOpportunity,
  } = useI18n();

  const [mode, setMode] = useState<TranslatorMode>('catalog');
  const [selectedId, setSelectedId] = useState<string>(
    () => initialOpportunityId ?? opportunities[0]?.id ?? '',
  );

  // BYOK Agent settings (API key stays strictly in component memory, never persisted)
  const [routerUrl, setRouterUrl] = useState<string>('http://localhost:11434/v1/chat/completions');
  const [modelName, setModelName] = useState<string>('gpt-4o-mini');
  const [apiKey, setApiKey] = useState<string>('');
  const [isRunningByok, setIsRunningByok] = useState<boolean>(false);

  // Universal Agent Bridge state
  const [importJson, setImportJson] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<{
    readonly kind: 'success' | 'error';
    readonly text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // External Submission Page Assistant state
  const [externalUrl, setExternalUrl] = useState<string>('');
  const [externalText, setExternalText] = useState<string>('');
  const [confirmedExternalFingerprint, setConfirmedExternalFingerprint] = useState<string | null>(
    null,
  );
  const [confirmedExternalEndpoint, setConfirmedExternalEndpoint] = useState<string | null>(null);
  const [externalResult, setExternalResult] = useState<string>('');
  const [externalError, setExternalError] = useState<string | null>(null);

  const currentExternalFingerprint = useMemo(
    () => (externalText.trim() !== '' ? computeTextFingerprint(externalText) : null),
    [externalText],
  );

  const isExternalSendConfirmed =
    currentExternalFingerprint !== null &&
    confirmedExternalFingerprint === currentExternalFingerprint &&
    confirmedExternalEndpoint === routerUrl.trim();

  const externalTextPreview = useMemo(() => {
    const trimmed = externalText.trim();
    if (trimmed === '') return '';
    if (trimmed.length <= 280) return trimmed;
    return `${trimmed.slice(0, 180)} … [${trimmed.length} chars total] … ${trimmed.slice(-80)}`;
  }, [externalText]);

  useEffect(() => {
    if (
      initialOpportunityId !== undefined &&
      opportunities.some((o) => o.id === initialOpportunityId)
    ) {
      setSelectedId(initialOpportunityId);
    } else if (!opportunities.some((o) => o.id === selectedId)) {
      setSelectedId(opportunities[0]?.id ?? '');
    }
  }, [initialOpportunityId, opportunities, selectedId]);

  const selectedOpportunity = useMemo(
    () => opportunities.find((o) => o.id === selectedId) ?? opportunities[0],
    [opportunities, selectedId],
  );

  const activeView = useMemo(
    () =>
      selectedOpportunity !== undefined ? getLocalizedOpportunity(selectedOpportunity) : undefined,
    [selectedOpportunity, getLocalizedOpportunity],
  );

  const catalogPrompt = useMemo(
    () =>
      selectedOpportunity !== undefined ? buildAgentTranslationPrompt(selectedOpportunity) : '',
    [selectedOpportunity],
  );

  const externalPrompt = useMemo(
    () =>
      externalText.trim() !== ''
        ? buildExternalPageTranslationPrompt(externalText, externalUrl)
        : '',
    [externalText, externalUrl],
  );

  const savedOverrideCount = Object.keys(userTranslations).length;
  const hasUserOverride =
    selectedOpportunity !== undefined && userTranslations[selectedOpportunity.id] !== undefined;

  async function handleCopyText(key: string, text: string): Promise<void> {
    try {
      if (navigator.clipboard !== undefined) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setStatusMessage({
        kind: 'error',
        text:
          locale === 'zh-CN'
            ? '剪贴板复制失败，请手动全选下方提示词文本。'
            : 'Clipboard copy failed; please select and copy the prompt text manually.',
      });
    }
  }

  function applyValidatedJson(rawText: string): void {
    if (selectedOpportunity === undefined) return;
    setStatusMessage(null);
    let parsed: unknown;
    try {
      parsed = extractJsonObjectFromAgentReply(rawText);
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      });
      return;
    }

    const validation = validateOpportunityTranslationPackage(parsed, selectedOpportunity);
    if (!validation.ok) {
      setStatusMessage({
        kind: 'error',
        text: validation.errors.join(' | '),
      });
      return;
    }

    saveAgentTranslation(packageToTranslationEntry(validation.value));
    setStatusMessage({
      kind: 'success',
      text: t('translator.importSuccess'),
    });
  }

  async function handleRunCatalogByok(): Promise<void> {
    if (selectedOpportunity === undefined) return;
    setIsRunningByok(true);
    setStatusMessage(null);
    try {
      const response = await callByokAgentForText({
        endpointUrl: routerUrl,
        model: modelName,
        apiKey,
        prompt: catalogPrompt,
      });
      if (!response.ok) {
        setStatusMessage({ kind: 'error', text: response.error });
        return;
      }
      setImportJson(response.content);
      applyValidatedJson(response.content);
    } finally {
      setIsRunningByok(false);
    }
  }

  async function handleRunExternalByok(): Promise<void> {
    if (externalText.trim() === '') return;
    if (!isExternalSendConfirmed || currentExternalFingerprint === null) {
      setExternalError(t('translator.externalConfirmRequired'));
      return;
    }
    setIsRunningByok(true);
    setExternalError(null);
    setExternalResult('');
    try {
      const response = await callByokAgentForExternalGuidelines({
        endpointUrl: routerUrl,
        model: modelName,
        apiKey,
        rawGuidelinesText: externalText,
        sourceUrl: externalUrl,
        consent: {
          confirmedPublicGuidelines: true,
          confirmedTextFingerprint: confirmedExternalFingerprint ?? '',
          confirmedEndpointUrl: confirmedExternalEndpoint ?? '',
        },
      });
      if (!response.ok) {
        setExternalError(response.error);
        return;
      }
      setExternalResult(response.content);
    } finally {
      setIsRunningByok(false);
    }
  }

  return (
    <section className="panel translator-panel" data-testid="agent-translator-panel">
      <div className="panel__head">
        <div>
          <h2>{t('translator.title')}</h2>
          <p className="panel__subtitle">{t('translator.subtitle')}</p>
        </div>
      </div>

      <div className="workspace-tabs" role="tablist" aria-label="Translation modes">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'catalog'}
          className={`tab-btn ${mode === 'catalog' ? 'tab-btn--active' : ''}`}
          onClick={() => setMode('catalog')}
          data-testid="translator-mode-catalog"
        >
          {t('translator.modeCatalog')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'external'}
          className={`tab-btn ${mode === 'external' ? 'tab-btn--active' : ''}`}
          onClick={() => setMode('external')}
          data-testid="translator-mode-external"
        >
          {t('translator.modeExternal')}
        </button>
      </div>

      {/* Shared BYOK Configuration */}
      <div className="translator-card">
        <h3>{t('translator.step1Title')}</h3>
        <div className="translator-grid">
          <label className="field">
            <span className="field__label">{t('translator.routerUrl')}</span>
            <input
              type="url"
              value={routerUrl}
              onChange={(e) => setRouterUrl(e.target.value)}
              placeholder="https://api.openai.com/v1/chat/completions"
              data-testid="translator-byok-url"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('translator.modelName')}</span>
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="gpt-4o-mini / claude-sonnet-4-6 / qwen2.5"
              data-testid="translator-byok-model"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('translator.apiKey')}</span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-... (optional for local Ollama)"
              autoComplete="off"
              data-testid="translator-byok-key"
            />
          </label>
        </div>
      </div>

      {mode === 'catalog' && selectedOpportunity !== undefined && (
        <div className="translator-stack">
          <div className="translator-card">
            <div className="translator-row">
              <label className="field field--wide">
                <span className="field__label">{t('translator.selectOpp')}</span>
                <select
                  value={selectedOpportunity.id}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setStatusMessage(null);
                  }}
                  data-testid="translator-opportunity-select"
                >
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.publisher} — {opp.title}
                    </option>
                  ))}
                </select>
              </label>

              <div className="translator-source-box">
                <span className="field__label">{t('translator.currentSource')}</span>
                <div className="translator-source-badges">
                  <span
                    className={`badge ${
                      activeView?.sourceKind === 'user_agent' ? 'badge--verified' : 'badge--review'
                    }`}
                    data-testid="translator-active-source"
                  >
                    {activeView?.sourceKind === 'user_agent'
                      ? t('badge.agentTranslation')
                      : activeView?.sourceKind === 'curated_builtin'
                        ? t('badge.curatedTranslation')
                        : t('badge.originalEn')}
                  </span>
                  {activeView?.isStale && (
                    <span className="badge badge--stale">{t('badge.staleTranslation')}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="translator-actions">
              <button
                type="button"
                className="btn btn--primary"
                disabled={isRunningByok}
                onClick={() => void handleRunCatalogByok()}
                data-testid="translator-byok-run"
              >
                {isRunningByok ? t('translator.running') : t('translator.runByok')}
              </button>
              {hasUserOverride && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    removeAgentTranslation(selectedOpportunity.id);
                    setStatusMessage(null);
                  }}
                  data-testid="translator-revert-btn"
                >
                  {t('translator.revertBuiltin')}
                </button>
              )}
            </div>
          </div>

          <div className="translator-card">
            <h3>{t('translator.step2Title')}</h3>
            <p className="panel__subtitle">{t('translator.step2Hint')}</p>

            <div className="translator-actions">
              <button
                type="button"
                className="btn"
                onClick={() => void handleCopyText('catalog-prompt', catalogPrompt)}
                data-testid="translator-copy-prompt"
              >
                {copiedKey === 'catalog-prompt'
                  ? t('translator.copied')
                  : t('translator.copyPrompt')}
              </button>
            </div>

            <textarea
              className="translator-textarea translator-textarea--readonly"
              readOnly
              rows={8}
              value={catalogPrompt}
              aria-label={t('translator.copyPrompt')}
              data-testid="translator-prompt-preview"
            />

            <label className="field field--wide">
              <span className="field__label">{t('translator.importLabel')}</span>
              <textarea
                className="translator-textarea"
                rows={8}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='{"schema": "wavehunter-opportunity-translation/v1", ...}'
                data-testid="translator-import-textarea"
              />
            </label>

            <div className="translator-actions">
              <button
                type="button"
                className="btn btn--primary"
                disabled={importJson.trim() === ''}
                onClick={() => applyValidatedJson(importJson)}
                data-testid="translator-import-submit"
              >
                {t('translator.importButton')}
              </button>
            </div>

            {statusMessage !== null && (
              <div
                className={statusMessage.kind === 'error' ? 'app__error' : 'translator-success'}
                role={statusMessage.kind === 'error' ? 'alert' : 'status'}
                data-testid={
                  statusMessage.kind === 'error'
                    ? 'translator-import-error'
                    : 'translator-import-success'
                }
              >
                {statusMessage.text}
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'external' && (
        <div className="translator-card">
          <label className="field field--wide">
            <span className="field__label">{t('translator.externalUrlLabel')}</span>
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://example-journal.org/submissions"
              data-testid="translator-external-url"
            />
          </label>

          <label className="field field--wide">
            <span className="field__label">{t('translator.externalTextLabel')}</span>
            <textarea
              className="translator-textarea"
              rows={8}
              value={externalText}
              onChange={(e) => {
                setExternalText(e.target.value);
                // Any edit invalidates prior confirmation immediately.
                setConfirmedExternalFingerprint(null);
                setConfirmedExternalEndpoint(null);
                setExternalError(null);
              }}
              placeholder="Paste the official English submission guidelines page here..."
              data-testid="translator-external-text"
            />
          </label>

          {externalText.trim() !== '' && (
            <div className="translator-confirm-box" data-testid="external-byok-confirm-box">
              <strong>{t('translator.externalConfirmTitle')}</strong>
              <p className="panel__subtitle">
                {t('translator.externalConfirmNotice')} (<code>{routerUrl.trim() || '—'}</code>)
              </p>
              <div className="translator-preview" data-testid="external-byok-preview">
                <span className="field__label">
                  {t('translator.externalPreviewLabel')} ({externalText.trim().length}{' '}
                  {locale === 'zh-CN' ? '字符' : 'chars'})
                </span>
                <pre className="translator-pre">{externalTextPreview}</pre>
              </div>
              <label className="translator-confirm-check">
                <input
                  type="checkbox"
                  checked={isExternalSendConfirmed}
                  onChange={(e) => {
                    if (e.target.checked && currentExternalFingerprint !== null) {
                      setConfirmedExternalFingerprint(currentExternalFingerprint);
                      setConfirmedExternalEndpoint(routerUrl.trim());
                      setExternalError(null);
                    } else {
                      setConfirmedExternalFingerprint(null);
                      setConfirmedExternalEndpoint(null);
                    }
                  }}
                  data-testid="external-byok-confirm-checkbox"
                />
                <span>{t('translator.externalConfirmCheckbox')}</span>
              </label>
            </div>
          )}

          <div className="translator-actions">
            <button
              type="button"
              className="btn"
              disabled={externalPrompt === ''}
              onClick={() => void handleCopyText('external-prompt', externalPrompt)}
              data-testid="translator-external-copy"
            >
              {copiedKey === 'external-prompt'
                ? t('translator.copied')
                : t('translator.externalCopyPrompt')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={externalPrompt === '' || !isExternalSendConfirmed || isRunningByok}
              onClick={() => void handleRunExternalByok()}
              data-testid="translator-external-run"
            >
              {isRunningByok ? t('translator.running') : t('translator.externalRunByok')}
            </button>
          </div>

          {externalError !== null && (
            <div className="app__error" role="alert">
              {externalError}
            </div>
          )}

          {externalResult !== '' && (
            <div className="translator-result" data-testid="translator-external-result">
              <h4>{t('translator.externalResultTitle')}</h4>
              <pre className="translator-pre">{externalResult}</pre>
            </div>
          )}
        </div>
      )}

      {/* Saved User-Agent Translations Summary */}
      <div className="translator-footer">
        <span data-testid="translator-saved-count">
          {t('translator.savedCount')} <strong>{savedOverrideCount}</strong>
        </span>
        {savedOverrideCount > 0 && (
          <button
            type="button"
            className="btn btn--small"
            onClick={clearAgentTranslations}
            data-testid="translator-clear-all"
          >
            {t('translator.clearAll')}
          </button>
        )}
      </div>

      {/* Literary Publishing Glossary Reference */}
      <details className="translator-glossary" data-testid="translator-glossary">
        <summary>
          <strong>{t('translator.glossaryTitle')}</strong> ({LITERARY_TRANSLATION_GLOSSARY.length})
        </summary>
        <p className="panel__subtitle">{t('translator.glossaryHint')}</p>
        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>English Term</th>
                <th>简体中文</th>
                <th>{locale === 'zh-CN' ? '术语释义与审校提示' : 'Publishing Nuance'}</th>
              </tr>
            </thead>
            <tbody>
              {LITERARY_TRANSLATION_GLOSSARY.map((item) => (
                <tr key={item.en}>
                  <td>
                    <strong>{item.en}</strong>
                  </td>
                  <td>{item.zh}</td>
                  <td>{locale === 'zh-CN' ? item.noteZh : item.noteEn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
