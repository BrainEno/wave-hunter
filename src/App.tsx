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
import {
  buildNodeStudioSourceGroups,
  mergeCampaignCandidateSources,
  type CrossCatalogMergeResult,
  type NodeStudioSourceGroup,
} from './campaign/sourceMerge';
import { CampaignPlannerPanel } from './components/CampaignPlannerPanel';
import { LiveDiscoveryHub } from './components/LiveDiscoveryHub';
import { OawNodeDeployStudio } from './components/OawNodeDeployStudio';
import { FictionalDemoSandboxBanner } from './components/FictionalDemoSandboxBanner';
import {
  buildDemoCampaignCandidates,
  loadDemoTrackerState,
  loadPersistedSandboxActive,
  persistDemoTrackerState,
  persistSandboxActive,
  resetDemoTrackerState,
} from './sandbox/demoSandbox';
import { loadCustomOpportunities, persistCustomOpportunities } from './customCatalog/storage';
import type { FederatedNodeQueryResult, FederatedOpportunityRecord } from './federation/types';
import { CatalogQuickTable } from './components/discovery/CatalogQuickTable';
import { CatalogViewToolbar } from './components/discovery/CatalogViewToolbar';
import {
  applyCatalogViewTransforms,
  countQuickFilterMatches,
  type CatalogQuickFilterId,
  type CatalogSortMode,
  type CatalogViewMode,
} from './components/discovery/catalogViewLogic';
import { MagazineGridView } from './components/discovery/MagazineGridView';
import { CommandPalette } from './components/shell/CommandPalette';
import { DesignSystemShowcaseDrawer } from './components/shell/DesignSystemShowcaseDrawer';
import type { WorkspaceTab } from './components/shell/navigationConfig';
import { PrintMonographHeader } from './design-system/patterns/PrintMonographHeader';
import { ShortcutsModal } from './components/shell/ShortcutsModal';
import { StudioFooter } from './components/shell/StudioFooter';
import { StudioMasthead } from './components/shell/StudioMasthead';
import { StudioOverviewStrip } from './components/shell/StudioOverviewStrip';
import { WorkspaceSidebarNav } from './components/shell/WorkspaceSidebarNav';
import { useTheme } from './design-system/theme/ThemeContext';

type CatalogState =
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'ready';
      readonly realCatalog: OpportunityCatalog;
      readonly demoCatalog: OpportunityCatalog;
    }
  | { readonly kind: 'error'; readonly message: string };

type CatalogSource = 'real' | 'live' | 'synthetic';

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
  const { locale, t, getLocalizedOpportunity } = useI18n();
  const { cycleTheme } = useTheme();
  const [catalogState, setCatalogState] = useState<CatalogState>({ kind: 'loading' });
  const [catalogSource, setCatalogSource] = useState<CatalogSource>(() =>
    loadPersistedSandboxActive() ? 'synthetic' : 'real',
  );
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
  const [demoTrackerState, setDemoTrackerState] = useState<TrackerState>(() =>
    loadDemoTrackerState(),
  );
  const [customOpportunities, setCustomOpportunities] = useState<readonly Opportunity[]>(
    () => loadCustomOpportunities().opportunities,
  );
  const [liveRecords, setLiveRecords] = useState<readonly FederatedOpportunityRecord[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const [designDrawerOpen, setDesignDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [catalogViewMode, setCatalogViewMode] = useState<CatalogViewMode>('split');
  const [quickFilters, setQuickFilters] = useState<readonly CatalogQuickFilterId[]>([]);
  const [sortMode, setSortMode] = useState<CatalogSortMode>('default');
  const asOfIso = useMemo(() => new Date().toISOString(), []);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        cycleTheme();
        return;
      }
      const target = event.target as HTMLElement | null;
      const isEditable =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isEditable && event.key === '?') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [cycleTheme]);

  const handleTrackerStateChange = useCallback((next: TrackerState) => {
    setTrackerState(next);
    persistTrackerState(next);
  }, []);

  const handleDemoTrackerStateChange = useCallback((next: TrackerState) => {
    setDemoTrackerState(next);
    persistDemoTrackerState(next);
  }, []);

  const handleResetDemoSandbox = useCallback(() => {
    const fresh = resetDemoTrackerState();
    setDemoTrackerState(fresh);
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

  const builtInRealIds = useMemo<ReadonlySet<string>>(() => {
    if (catalogState.kind !== 'ready') return new Set<string>();
    return new Set(catalogState.realCatalog.opportunities.map((o) => o.id));
  }, [catalogState]);

  const mergedRealCatalog = useMemo<OpportunityCatalog | undefined>(() => {
    if (catalogState.kind !== 'ready') return undefined;
    const safeCustom = customOpportunities.filter((opp) => !builtInRealIds.has(opp.id));
    if (safeCustom.length === 0) return catalogState.realCatalog;
    return {
      provenance: catalogState.realCatalog.provenance,
      opportunities: [...safeCustom, ...catalogState.realCatalog.opportunities],
    };
  }, [catalogState, customOpportunities, builtInRealIds]);

  const liveCatalog = useMemo<OpportunityCatalog>(
    () => ({
      provenance: {
        kind:
          liveRecords.length > 0 && liveRecords.every((r) => !r.synthetic)
            ? 'verified_live'
            : 'synthetic_demo',
        note: t('liveHub.liveBannerNote'),
      },
      opportunities: liveRecords.map((r) => r.opportunity),
    }),
    [liveRecords, t],
  );

  const activeCatalog = useMemo<OpportunityCatalog | undefined>(() => {
    if (catalogState.kind !== 'ready') return undefined;
    if (catalogSource === 'real') return mergedRealCatalog;
    if (catalogSource === 'live') return liveCatalog;
    return catalogState.demoCatalog;
  }, [catalogState, catalogSource, mergedRealCatalog, liveCatalog]);

  const campaignCandidateMerge = useMemo<CrossCatalogMergeResult>(() => {
    if (catalogState.kind !== 'ready') {
      return {
        opportunities: [],
        sourceById: new Map(),
        counts: {
          builtInReal: 0,
          customReal: 0,
          liveOawPeerAttested: 0,
          excludedSyntheticLive: 0,
          skippedDuplicates: 0,
        },
      };
    }
    return mergeCampaignCandidateSources({
      builtInReal: catalogState.realCatalog.opportunities,
      customReal: customOpportunities,
      liveRecords,
    });
  }, [catalogState, customOpportunities, liveRecords]);

  const demoCampaignCandidates = useMemo(() => {
    if (catalogState.kind !== 'ready') {
      return buildDemoCampaignCandidates({ syntheticDemo: [], realIdsToBlock: builtInRealIds });
    }
    return buildDemoCampaignCandidates({
      syntheticDemo: catalogState.demoCatalog.opportunities,
      realIdsToBlock: builtInRealIds,
    });
  }, [catalogState, builtInRealIds]);

  const nodeStudioSourceGroups = useMemo<readonly NodeStudioSourceGroup[]>(() => {
    if (catalogState.kind !== 'ready') return [];
    return buildNodeStudioSourceGroups({
      builtInReal: catalogState.realCatalog.opportunities,
      customReal: customOpportunities,
      liveRecords,
      syntheticDemo: catalogState.demoCatalog.opportunities,
    });
  }, [catalogState, customOpportunities, liveRecords]);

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

  const quickFilterCounts = useMemo(() => countQuickFilterMatches(opportunities), [opportunities]);

  const displayedOpportunities = useMemo(
    () => applyCatalogViewTransforms(opportunities, quickFilters, sortMode),
    [opportunities, quickFilters, sortMode],
  );

  const handleToggleQuickFilter = useCallback((id: CatalogQuickFilterId) => {
    setQuickFilters((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleSelectAndInspect = useCallback((id: string) => {
    setSelectedId(id);
    setCatalogViewMode('split');
  }, []);

  const realEntries = useMemo(() => {
    if (mergedRealCatalog === undefined) return [];
    return buildRealCheckableEntries(mergedRealCatalog.opportunities);
  }, [mergedRealCatalog]);

  const demoEntries = useMemo(() => {
    if (catalogState.kind !== 'ready') return [];
    return buildDemoCheckableEntries(catalogState.demoCatalog.opportunities);
  }, [catalogState]);

  const liveEntries = useMemo(() => liveRecords.map((r) => r.checkable), [liveRecords]);

  const checkableEntries = useMemo(
    () => [...realEntries, ...liveEntries, ...demoEntries],
    [realEntries, liveEntries, demoEntries],
  );

  const activeSourceEntries = useMemo(() => {
    if (catalogSource === 'real') return realEntries;
    if (catalogSource === 'live') return liveEntries;
    return demoEntries;
  }, [catalogSource, realEntries, liveEntries, demoEntries]);

  const handleAddCustomOpportunity = useCallback((opp: Opportunity) => {
    setCustomOpportunities((prev) => {
      const next = [opp, ...prev.filter((item) => item.id !== opp.id)];
      persistCustomOpportunities(next);
      return next;
    });
    setCatalogSource('real');
    setSelectedId(opp.id);
  }, []);

  const handleImportCustomOpportunities = useCallback((opps: readonly Opportunity[]) => {
    setCustomOpportunities((prev) => {
      const incomingIds = new Set(opps.map((o) => o.id));
      const next = [...opps, ...prev.filter((item) => !incomingIds.has(item.id))];
      persistCustomOpportunities(next);
      return next;
    });
    setCatalogSource('real');
  }, []);

  const handleDeleteCustomOpportunity = useCallback((opportunityId: string) => {
    setCustomOpportunities((prev) => {
      const next = prev.filter((item) => item.id !== opportunityId);
      persistCustomOpportunities(next);
      return next;
    });
    setSelectedId((prev) => (prev === opportunityId ? null : prev));
  }, []);

  const handleLiveQueryResults = useCallback((results: readonly FederatedNodeQueryResult[]) => {
    setLiveRecords((prev) => {
      const byOrigin = new Map<string, FederatedOpportunityRecord>(
        prev.map((rec) => [rec.nodeOrigin, rec]),
      );
      for (const res of results) {
        if (res.ok) {
          byOrigin.set(res.record.nodeOrigin, res.record);
        } else {
          byOrigin.delete(res.nodeOrigin);
        }
      }
      return Array.from(byOrigin.values());
    });
  }, []);

  const handleInspectLiveOpportunity = useCallback((opportunityId: string) => {
    setCatalogSource('live');
    setCatalogViewMode('split');
    setSelectedId(opportunityId);
  }, []);

  const selected = useMemo<Opportunity | undefined>(() => {
    if (activeCatalog === undefined || selectedId === null) return undefined;
    return activeCatalog.opportunities.find((o) => o.id === selectedId);
  }, [activeCatalog, selectedId]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const handleSwitchCatalogSource = useCallback((next: CatalogSource) => {
    setCatalogSource(next);
    persistSandboxActive(next === 'synthetic');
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

  const handleJumpToPublisher = useCallback((id: string) => {
    setActiveTab('discovery');
    setSelectedId(id);
  }, []);

  const activeSubmissionCount = useMemo(
    () =>
      trackerState.submissions.filter(
        (s) =>
          s.status === 'submitted' || s.status === 'under_review' || s.status === 'shortlisted',
      ).length,
    [trackerState.submissions],
  );

  return (
    <div className="app">
      <StudioMasthead
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenDesignSystem={() => setDesignDrawerOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {catalogState.kind === 'ready' && catalogSource === 'real' && (
        <RealCatalogBanner
          counts={summarizeVerificationCounts(catalogState.realCatalog.opportunities)}
          note={catalogState.realCatalog.provenance.note}
        />
      )}
      {catalogState.kind === 'ready' && catalogSource === 'synthetic' && (
        <>
          <FictionalDemoSandboxBanner
            activeTab={activeTab}
            demoSubmissionCount={demoTrackerState.submissions.length}
            onSelectTab={setActiveTab}
            onResetDemo={handleResetDemoSandbox}
            onExitSandbox={() => handleSwitchCatalogSource('real')}
          />
          <DemoBanner note={catalogState.demoCatalog.provenance.note} />
        </>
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
          <PrintMonographHeader
            kicker="WAVEHUNTER · ATELIER PRESS ARCHIVAL FOLIO"
            title="WaveHunter Literary Submission Dossier"
            metadata={[
              { label: 'Active Workspace', value: activeTab },
              {
                label: 'Catalog Source',
                value:
                  catalogSource === 'real' ? 'Verified Real Catalog' : 'Synthetic Demo Fixtures',
              },
              { label: 'Markets Loaded', value: String(activeCatalog.opportunities.length) },
            ]}
          />
          <StudioOverviewStrip
            opportunities={activeCatalog.opportunities}
            trackerState={trackerState}
          />

          <div className="studio-workspace">
            <WorkspaceSidebarNav
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              compareCount={compareIds.length}
              activeSubmissionCount={activeSubmissionCount}
            />

            <div className="studio-workspace__stage">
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
                      {t('catalog.realPublishers')} ({mergedRealCatalog?.opportunities.length ?? 0})
                    </button>
                    <button
                      type="button"
                      aria-pressed={catalogSource === 'live'}
                      className={`tab-btn ${catalogSource === 'live' ? 'tab-btn--active' : ''}`}
                      onClick={() => handleSwitchCatalogSource('live')}
                      data-testid="catalog-source-live"
                    >
                      {t('liveHub.sourceLiveNodes')} ({liveRecords.length})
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
                  <LiveDiscoveryHub
                    liveRecords={liveRecords}
                    customOpportunities={customOpportunities}
                    reservedIds={builtInRealIds}
                    onLiveResults={handleLiveQueryResults}
                    onClearLive={() => setLiveRecords([])}
                    onInspectLiveOpportunity={handleInspectLiveOpportunity}
                    onAddCustomOpportunity={handleAddCustomOpportunity}
                    onImportCustomOpportunities={handleImportCustomOpportunities}
                    onDeleteCustomOpportunity={handleDeleteCustomOpportunity}
                  />
                  <FilterBar query={query} onChange={setQuery} />
                  <CatalogViewToolbar
                    viewMode={catalogViewMode}
                    onViewModeChange={setCatalogViewMode}
                    activeQuickFilters={quickFilters}
                    onToggleQuickFilter={handleToggleQuickFilter}
                    onClearQuickFilters={() => setQuickFilters([])}
                    quickFilterCounts={quickFilterCounts}
                    sortMode={sortMode}
                    onSortModeChange={setSortMode}
                  />
                  {catalogViewMode === 'grid' ? (
                    displayedOpportunities.length === 0 ? (
                      <p className="app__empty">{t('catalog.emptySearch')}</p>
                    ) : (
                      <MagazineGridView
                        opportunities={displayedOpportunities}
                        selectedId={selectedId}
                        onSelect={handleSelectAndInspect}
                        onCheckEligibility={handleCheckOpportunity}
                        onTranslateWithAgent={handleTranslateOpportunity}
                      />
                    )
                  ) : catalogViewMode === 'table' ? (
                    displayedOpportunities.length === 0 ? (
                      <p className="app__empty">{t('catalog.emptySearch')}</p>
                    ) : (
                      <CatalogQuickTable
                        opportunities={displayedOpportunities}
                        selectedId={selectedId}
                        onSelect={handleSelectAndInspect}
                      />
                    )
                  ) : (
                    <div className="app__results">
                      <div className="app__list">
                        <p className="app__count" data-testid="catalog-result-count">
                          {displayedOpportunities.length}{' '}
                          {displayedOpportunities.length === 1
                            ? t('catalog.resultSingle')
                            : t('catalog.resultPlural')}
                        </p>
                        {displayedOpportunities.length === 0 ? (
                          <p className="app__empty">{t('catalog.emptySearch')}</p>
                        ) : (
                          <ul className="app__cards">
                            {displayedOpportunities.map((opportunity) => (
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
                  )}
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
                    entries={catalogSource === 'synthetic' ? demoEntries : checkableEntries}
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
                  <CampaignPlannerPanel
                    mergedCandidates={campaignCandidateMerge}
                    demoCandidates={demoCampaignCandidates}
                    isDemoSandbox={catalogSource === 'synthetic'}
                    trackerState={catalogSource === 'synthetic' ? demoTrackerState : trackerState}
                    onTrackerStateChange={
                      catalogSource === 'synthetic'
                        ? handleDemoTrackerStateChange
                        : handleTrackerStateChange
                    }
                    defaultWordCount={checkerWordCount}
                    asOfIso={asOfIso}
                  />
                  <SchedulerPanel
                    entries={catalogSource === 'synthetic' ? demoEntries : checkableEntries}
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
                  <OawNodeDeployStudio
                    sourceGroups={
                      catalogSource === 'synthetic'
                        ? nodeStudioSourceGroups.filter((g) => g.groupId === 'synthetic_demo')
                        : nodeStudioSourceGroups
                    }
                  />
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
                    trackerState={catalogSource === 'synthetic' ? demoTrackerState : trackerState}
                    onTrackerStateChange={
                      catalogSource === 'synthetic'
                        ? handleDemoTrackerStateChange
                        : handleTrackerStateChange
                    }
                    defaultWordCount={checkerWordCount}
                    asOfIso={asOfIso}
                    isDemoSandbox={catalogSource === 'synthetic'}
                    onResetDemoSandbox={handleResetDemoSandbox}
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
                    trackerState={catalogSource === 'synthetic' ? demoTrackerState : trackerState}
                    defaultWordCount={checkerWordCount}
                    asOfIso={asOfIso}
                  />
                </div>
              )}

              {activeTab === 'conformance' && (
                <div className="workspace-stack">
                  <ConformancePanel
                    opportunities={activeCatalog.opportunities}
                    catalogKind={catalogSource === 'real' ? 'real' : 'synthetic'}
                    trackerState={trackerState}
                  />
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      <StudioFooter
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenDesignSystem={() => setDesignDrawerOpen(true)}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSelectTab={setActiveTab}
        onSelectPublisher={handleJumpToPublisher}
        opportunities={activeCatalog?.opportunities ?? []}
      />

      <DesignSystemShowcaseDrawer
        open={designDrawerOpen}
        onClose={() => setDesignDrawerOpen(false)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
