/**
 * WaveHunter discovery and evidence-grounded verification shell.
 *
 * Loads and validates both the curated Real Publisher Opportunity Catalog
 * (verified against official publisher guidelines) and the strictly separated
 * synthetic demo catalog at startup, mounts the official nsDeploy browser
 * workbench (with WaveHunter security hardening), and provides focused
 * workspace tabs for:
 *   - Discovery (filterable real-publisher catalog + separate synthetic fixtures)
 *   - Eligibility & Word Count (strictly browser-local counter + deterministic rules)
 *   - Scheduler (conservative budget & simultaneous-submission planner)
 *   - Publisher Nodes (Profile 0.2 static node generator & contract inspector)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Opportunity, OpportunityCatalog } from './domain/opportunity';
import type { CatalogQuery } from './domain/catalog';
import { DEFAULT_QUERY, parseCatalogQuery, searchOpportunities } from './domain/catalog';
import { loadDemoCatalog } from './data/demoCatalog';
import { buildDemoCheckableEntries } from './data/demoEvidence';
import {
  buildRealCheckableEntries,
  loadRealCatalog,
  summarizeVerificationCounts,
} from './data/realCatalog';
import { DemoBanner, RealCatalogBanner } from './components/Badges';
import { FilterBar } from './components/FilterBar';
import { OpportunityCard } from './components/OpportunityCard';
import { OpportunityDetail } from './components/OpportunityDetail';
import { WordCounterPanel } from './components/WordCounterPanel';
import { EligibilityPanel } from './components/EligibilityPanel';
import { SchedulerPanel } from './components/SchedulerPanel';
import { PublisherNodePanel } from './components/PublisherNodePanel';
import { BatchScreenerPanel } from './components/BatchScreenerPanel';
import { ComparePanel } from './components/ComparePanel';
import { CatalogAuditPanel } from './components/CatalogAuditPanel';
import { AgentTranslatorPanel } from './components/AgentTranslatorPanel';
import { ConformancePanel } from './components/ConformancePanel';
import { RightsAnalyzerPanel } from './components/rights/RightsAnalyzerPanel';
import { SubmissionPreflightPanel } from './components/templates/SubmissionPreflightPanel';
import { SubmissionTrackerPanel } from './components/tracker/SubmissionTrackerPanel';
import { loadTrackerState, persistTrackerState } from './tracker/storage';
import type { TrackerState } from './tracker/types';
import { useI18n } from './i18n/I18nContext';
import { MAX_COMPARE_ITEMS } from './compare/opportunityComparator';
import {
  buildAuthorWorkAttributes,
  DEFAULT_SHARED_AUTHOR_PROFILE,
  parseMaxEvidenceAgeDays,
  type SharedAuthorProfileDraft,
} from './batch/authorProfile';
import { AgentWorkbench } from './agent/AgentWorkbench';

type CatalogState =
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'ready';
      readonly realCatalog: OpportunityCatalog;
      readonly demoCatalog: OpportunityCatalog;
    }
  | { readonly kind: 'error'; readonly message: string };

type CatalogSource = 'real' | 'synthetic';
type WorkspaceTab =
  | 'discovery'
  | 'batch'
  | 'compare'
  | 'eligibility'
  | 'scheduler'
  | 'tracker'
  | 'rights'
  | 'preflight'
  | 'audit'
  | 'nodes'
  | 'translator'
  | 'conformance';

function queryToSearchParams(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim() !== '') params.set('q', query.search);
  if (query.genre !== 'all') params.set('genre', query.genre);
  if (query.status !== 'all') params.set('status', query.status);
  if (query.type !== 'all') params.set('type', query.type);
  if (query.deadline !== 'all') params.set('deadline', query.deadline);
  return params;
}

export function App(): React.ReactElement {
  const { locale, setLocale, t, getLocalizedOpportunity } = useI18n();
  const [catalogState, setCatalogState] = useState<CatalogState>({ kind: 'loading' });
  const [catalogSource, setCatalogSource] = useState<CatalogSource>('real');
  const [query, setQuery] = useState<CatalogQuery>(DEFAULT_QUERY);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('discovery');
  const [checkerWordCount, setCheckerWordCount] = useState<number | null>(2000);
  const [sharedAuthorProfile, setSharedAuthorProfile] = useState<SharedAuthorProfileDraft>(
    DEFAULT_SHARED_AUTHOR_PROFILE,
  );
  const [checkerOpportunityId, setCheckerOpportunityId] = useState('lantern-grove-fiction-demo');
  const [translatorOpportunityId, setTranslatorOpportunityId] = useState<string | undefined>(
    undefined,
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [trackerState, setTrackerState] = useState<TrackerState>(() => loadTrackerState());
  const asOfIso = useMemo(() => new Date().toISOString(), []);

  const handleTrackerStateChange = useCallback((next: TrackerState) => {
    setTrackerState(next);
    persistTrackerState(next);
  }, []);

  const sharedAuthorAttributes = useMemo(
    () => buildAuthorWorkAttributes(sharedAuthorProfile, checkerWordCount),
    [sharedAuthorProfile, checkerWordCount],
  );
  const sharedMaxEvidenceAgeDays = useMemo(
    () => parseMaxEvidenceAgeDays(sharedAuthorProfile.maxEvidenceAgeDays, 90),
    [sharedAuthorProfile.maxEvidenceAgeDays],
  );

  // Load and validate both catalogs once; keep real and synthetic records strictly separated.
  useEffect(() => {
    const realResult = loadRealCatalog();
    const demoResult = loadDemoCatalog();
    if (realResult.ok && demoResult.ok) {
      setCatalogState({
        kind: 'ready',
        realCatalog: realResult.value,
        demoCatalog: demoResult.value,
      });
    } else {
      const errors = [
        ...(realResult.ok
          ? []
          : realResult.errors.map((e) => `realCatalog.${e.path}: ${e.message}`)),
        ...(demoResult.ok
          ? []
          : demoResult.errors.map((e) => `demoCatalog.${e.path}: ${e.message}`)),
      ];
      setCatalogState({
        kind: 'error',
        message: errors.join('\n'),
      });
    }
  }, []);

  // Initialize filters from the URL, validating the parameters.
  useEffect(() => {
    const result = parseCatalogQuery(new URL(window.location.href).searchParams);
    if (result.ok) {
      setQuery(result.value);
      setQueryError(null);
    } else {
      setQueryError(result.errors.map((e) => `${e.path}: ${e.message}`).join('; '));
    }
    const onPopState = () => {
      const parsed = parseCatalogQuery(new URL(window.location.href).searchParams);
      if (parsed.ok) {
        setQuery(parsed.value);
        setQueryError(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync filters back to the URL without creating history entries.
  useEffect(() => {
    const params = queryToSearchParams(query);
    const search = params.toString();
    const next = `${window.location.pathname}${search !== '' ? `?${search}` : ''}`;
    window.history.replaceState(null, '', next);
  }, [query]);

  const activeCatalog = useMemo<OpportunityCatalog | undefined>(() => {
    if (catalogState.kind !== 'ready') return undefined;
    return catalogSource === 'real' ? catalogState.realCatalog : catalogState.demoCatalog;
  }, [catalogState, catalogSource]);

  const opportunities = useMemo<Opportunity[]>(() => {
    if (activeCatalog === undefined) return [];
    const searchTerm = query.search.trim().toLowerCase();
    if (locale === 'en' || searchTerm === '') {
      return searchOpportunities(activeCatalog.opportunities, query);
    }
    // Apply structured filters first, then match both canonical English and localized Chinese text.
    const structurallyMatched = searchOpportunities(activeCatalog.opportunities, {
      ...query,
      search: '',
    });
    return structurallyMatched.filter((opp) => {
      const view = getLocalizedOpportunity(opp);
      const haystack = [
        opp.title,
        opp.publisher,
        opp.submissionRequirementsSummary,
        opp.rightsSummary,
        view.title,
        view.submissionRequirementsSummary,
        view.rightsSummary,
        view.aiPolicySummary ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(searchTerm);
    });
  }, [activeCatalog, query, locale, getLocalizedOpportunity]);

  const realEntries = useMemo(() => {
    if (catalogState.kind !== 'ready') return [];
    return buildRealCheckableEntries(catalogState.realCatalog.opportunities);
  }, [catalogState]);

  const demoEntries = useMemo(() => {
    if (catalogState.kind !== 'ready') return [];
    return buildDemoCheckableEntries(catalogState.demoCatalog.opportunities);
  }, [catalogState]);

  const checkableEntries = useMemo(
    () => [...realEntries, ...demoEntries],
    [realEntries, demoEntries],
  );

  const activeSourceEntries = useMemo(
    () => (catalogSource === 'real' ? realEntries : demoEntries),
    [catalogSource, realEntries, demoEntries],
  );

  const selected = useMemo<Opportunity | undefined>(() => {
    if (activeCatalog === undefined || selectedId === null) return undefined;
    return activeCatalog.opportunities.find((o) => o.id === selectedId);
  }, [activeCatalog, selectedId]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const handleSwitchCatalogSource = useCallback((next: CatalogSource) => {
    setCatalogSource(next);
    setSelectedId(null);
    setCompareIds([]);
  }, []);

  const handleToggleCompareId = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_COMPARE_ITEMS) return prev;
      return [...prev, id];
    });
  }, []);

  const handleCheckOpportunity = useCallback((id: string) => {
    setCheckerOpportunityId(id);
    setActiveTab('eligibility');
  }, []);

  const handleTranslateOpportunity = useCallback((id: string) => {
    setTranslatorOpportunityId(id);
    setActiveTab('translator');
  }, []);

  return (
    <div className="app">
      <header className="app__header">
        <div className="app__title-row">
          <div>
            <h1>WaveHunter</h1>
            <p className="app__tagline">{t('app.tagline')}</p>
          </div>
          <div className="app__header-controls">
            <div
              className="lang-switcher"
              role="group"
              aria-label={t('lang.label')}
              data-testid="language-switcher"
            >
              <button
                type="button"
                className={`lang-switcher__btn ${locale === 'en' ? 'lang-switcher__btn--active' : ''}`}
                aria-pressed={locale === 'en'}
                onClick={() => setLocale('en')}
                data-testid="lang-toggle-en"
              >
                {t('lang.en')}
              </button>
              <button
                type="button"
                className={`lang-switcher__btn ${locale === 'zh-CN' ? 'lang-switcher__btn--active' : ''}`}
                aria-pressed={locale === 'zh-CN'}
                onClick={() => setLocale('zh-CN')}
                data-testid="lang-toggle-zh"
              >
                {t('lang.zh')}
              </button>
            </div>
            <span className="privacy-pill">{t('app.protocolPill')}</span>
          </div>
        </div>
      </header>

      {catalogState.kind === 'ready' && catalogSource === 'real' && (
        <RealCatalogBanner
          counts={summarizeVerificationCounts(catalogState.realCatalog.opportunities)}
          note={catalogState.realCatalog.provenance.note}
        />
      )}
      {catalogState.kind === 'ready' && catalogSource === 'synthetic' && (
        <DemoBanner note={catalogState.demoCatalog.provenance.note} />
      )}
      {catalogState.kind === 'ready' && (
        <AgentWorkbench catalog={catalogState.demoCatalog} realCatalog={catalogState.realCatalog} />
      )}

      {queryError !== null && (
        <div className="app__error" role="alert">
          {t('app.invalidUrlFilters')} {queryError}
        </div>
      )}

      {catalogState.kind === 'loading' && <p className="app__status">{t('app.loading')}</p>}

      {catalogState.kind === 'error' && (
        <div className="app__error" role="alert">
          <p>{t('app.catalogError')}</p>
          <pre>{catalogState.message}</pre>
        </div>
      )}

      {catalogState.kind === 'ready' && activeCatalog !== undefined && (
        <main className="app__main">
          <nav className="workspace-tabs" aria-label="WaveHunter workspace sections" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'discovery'}
              className={`tab-btn ${activeTab === 'discovery' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('discovery')}
              data-testid="tab-discovery"
            >
              {t('tab.discovery')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'batch'}
              className={`tab-btn ${activeTab === 'batch' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('batch')}
              data-testid="tab-batch"
            >
              {t('tab.batch')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'compare'}
              className={`tab-btn ${activeTab === 'compare' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('compare')}
              data-testid="tab-compare"
            >
              {t('tab.compare')} ({compareIds.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'eligibility'}
              className={`tab-btn ${activeTab === 'eligibility' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('eligibility')}
              data-testid="tab-eligibility"
            >
              {t('tab.eligibility')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'scheduler'}
              className={`tab-btn ${activeTab === 'scheduler' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('scheduler')}
              data-testid="tab-scheduler"
            >
              {t('tab.scheduler')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tracker'}
              className={`tab-btn ${activeTab === 'tracker' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('tracker')}
              data-testid="tab-tracker"
            >
              {t('tab.tracker')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rights'}
              className={`tab-btn ${activeTab === 'rights' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('rights')}
              data-testid="tab-rights"
            >
              {t('tab.rights')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preflight'}
              className={`tab-btn ${activeTab === 'preflight' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('preflight')}
              data-testid="tab-preflight"
            >
              {t('tab.preflight')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'audit'}
              className={`tab-btn ${activeTab === 'audit' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('audit')}
              data-testid="tab-audit"
            >
              {t('tab.audit')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'nodes'}
              className={`tab-btn ${activeTab === 'nodes' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('nodes')}
              data-testid="tab-nodes"
            >
              {t('tab.nodes')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'translator'}
              className={`tab-btn ${activeTab === 'translator' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('translator')}
              data-testid="tab-translator"
            >
              {t('tab.translator')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'conformance'}
              className={`tab-btn ${activeTab === 'conformance' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('conformance')}
              data-testid="tab-conformance"
            >
              {t('tab.conformance')}
            </button>
          </nav>

          {activeTab === 'discovery' && (
            <>
              <div
                className="workspace-tabs"
                role="group"
                aria-label="Catalog data source"
                data-testid="catalog-source-toggle"
              >
                <button
                  type="button"
                  aria-pressed={catalogSource === 'real'}
                  className={`tab-btn ${catalogSource === 'real' ? 'tab-btn--active' : ''}`}
                  onClick={() => handleSwitchCatalogSource('real')}
                  data-testid="catalog-source-real"
                >
                  {t('catalog.realPublishers')} ({catalogState.realCatalog.opportunities.length})
                </button>
                <button
                  type="button"
                  aria-pressed={catalogSource === 'synthetic'}
                  className={`tab-btn ${catalogSource === 'synthetic' ? 'tab-btn--active' : ''}`}
                  onClick={() => handleSwitchCatalogSource('synthetic')}
                  data-testid="catalog-source-synthetic"
                >
                  {t('catalog.syntheticDemo')} ({catalogState.demoCatalog.opportunities.length})
                </button>
              </div>
              <FilterBar query={query} onChange={setQuery} />
              <div className="app__results">
                <div className="app__list">
                  <p className="app__count" data-testid="catalog-result-count">
                    {opportunities.length}{' '}
                    {opportunities.length === 1
                      ? t('catalog.resultSingle')
                      : t('catalog.resultPlural')}
                  </p>
                  {opportunities.length === 0 ? (
                    <p className="app__empty">{t('catalog.emptySearch')}</p>
                  ) : (
                    <ul className="app__cards">
                      {opportunities.map((opportunity) => (
                        <li key={opportunity.id}>
                          <OpportunityCard
                            opportunity={opportunity}
                            selected={selectedId === opportunity.id}
                            onSelect={handleSelect}
                            provenanceKind={activeCatalog.provenance.kind}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="app__detail">
                  {selected === undefined ? (
                    <p className="app__empty">{t('catalog.selectPrompt')}</p>
                  ) : (
                    <OpportunityDetail
                      opportunity={selected}
                      onClose={() => setSelectedId(null)}
                      onCheckEligibility={handleCheckOpportunity}
                      onTranslateWithAgent={handleTranslateOpportunity}
                      provenanceKind={activeCatalog.provenance.kind}
                    />
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'batch' && (
            <div className="workspace-stack">
              <BatchScreenerPanel
                entries={activeSourceEntries}
                catalogLabel={
                  catalogSource === 'real' ? 'Real Publishers' : 'Synthetic Demo Fixtures'
                }
                wordCount={checkerWordCount}
                onWordCountChange={setCheckerWordCount}
                authorProfile={sharedAuthorProfile}
                onAuthorProfileChange={setSharedAuthorProfile}
                asOfIso={asOfIso}
                compareIds={compareIds}
                onToggleCompareId={handleToggleCompareId}
                onOpenCompare={() => setActiveTab('compare')}
                onInspectSingle={handleCheckOpportunity}
              />
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="workspace-stack">
              <ComparePanel
                entries={activeSourceEntries}
                selectedIds={compareIds}
                onToggleId={handleToggleCompareId}
                onClearSelection={() => setCompareIds([])}
                asOfIso={asOfIso}
                author={sharedAuthorAttributes}
                maxEvidenceAgeDays={sharedMaxEvidenceAgeDays}
                onEditAuthorProfile={() => setActiveTab('batch')}
              />
            </div>
          )}

          {activeTab === 'eligibility' && (
            <div className="workspace-stack">
              <WordCounterPanel
                activeWordCount={checkerWordCount}
                onApplyWordCount={setCheckerWordCount}
              />
              <EligibilityPanel
                entries={checkableEntries}
                selectedOpportunityId={checkerOpportunityId}
                onSelectOpportunityId={setCheckerOpportunityId}
                wordCount={checkerWordCount}
                onWordCountChange={setCheckerWordCount}
                asOfIso={asOfIso}
              />
            </div>
          )}

          {activeTab === 'scheduler' && (
            <div className="workspace-stack">
              <SchedulerPanel
                entries={checkableEntries}
                wordCount={checkerWordCount}
                asOfIso={asOfIso}
              />
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="workspace-stack">
              <CatalogAuditPanel
                catalog={activeCatalog}
                entries={activeSourceEntries}
                asOfIso={asOfIso}
                author={sharedAuthorAttributes}
              />
            </div>
          )}

          {activeTab === 'nodes' && (
            <div className="workspace-stack">
              <PublisherNodePanel />
            </div>
          )}

          {activeTab === 'translator' && (
            <div className="workspace-stack">
              <AgentTranslatorPanel
                opportunities={activeCatalog.opportunities}
                initialOpportunityId={translatorOpportunityId}
              />
            </div>
          )}

          {activeTab === 'tracker' && (
            <div className="workspace-stack">
              <SubmissionTrackerPanel
                opportunities={activeCatalog.opportunities}
                trackerState={trackerState}
                onTrackerStateChange={handleTrackerStateChange}
                defaultWordCount={checkerWordCount}
                asOfIso={asOfIso}
              />
            </div>
          )}

          {activeTab === 'rights' && (
            <div className="workspace-stack">
              <RightsAnalyzerPanel opportunities={activeCatalog.opportunities} />
            </div>
          )}

          {activeTab === 'preflight' && (
            <div className="workspace-stack">
              <SubmissionPreflightPanel
                opportunities={activeCatalog.opportunities}
                trackerState={trackerState}
                defaultWordCount={checkerWordCount}
                asOfIso={asOfIso}
              />
            </div>
          )}

          {activeTab === 'conformance' && (
            <div className="workspace-stack">
              <ConformancePanel
                opportunities={activeCatalog.opportunities}
                catalogKind={catalogSource}
                trackerState={trackerState}
              />
            </div>
          )}
        </main>
      )}
    </div>
  );
}
