/**
 * WaveHunter discovery and evidence-grounded verification shell.
 *
 * Loads and validates the synthetic demo catalog at startup, mounts the
 * official nsDeploy browser workbench (with WaveHunter security hardening),
 * and provides focused workspace tabs for:
 *   - Discovery (filterable opportunity catalog)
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
import { DemoBanner } from './components/Badges';
import { FilterBar } from './components/FilterBar';
import { OpportunityCard } from './components/OpportunityCard';
import { OpportunityDetail } from './components/OpportunityDetail';
import { WordCounterPanel } from './components/WordCounterPanel';
import { EligibilityPanel } from './components/EligibilityPanel';
import { SchedulerPanel } from './components/SchedulerPanel';
import { PublisherNodePanel } from './components/PublisherNodePanel';
import { AgentWorkbench } from './agent/AgentWorkbench';

type CatalogState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly catalog: OpportunityCatalog }
  | { readonly kind: 'error'; readonly message: string };

type WorkspaceTab = 'discovery' | 'eligibility' | 'scheduler' | 'nodes';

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
  const [catalogState, setCatalogState] = useState<CatalogState>({ kind: 'loading' });
  const [query, setQuery] = useState<CatalogQuery>(DEFAULT_QUERY);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('discovery');
  const [checkerWordCount, setCheckerWordCount] = useState<number | null>(2000);
  const [checkerOpportunityId, setCheckerOpportunityId] = useState('lantern-grove-fiction-demo');
  const asOfIso = useMemo(() => new Date().toISOString(), []);

  // Load and validate the demo catalog once.
  useEffect(() => {
    const result = loadDemoCatalog();
    if (result.ok) {
      setCatalogState({ kind: 'ready', catalog: result.value });
    } else {
      setCatalogState({
        kind: 'error',
        message: result.errors.map((e) => `${e.path}: ${e.message}`).join('\n'),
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

  const opportunities = useMemo<Opportunity[]>(() => {
    if (catalogState.kind !== 'ready') return [];
    return searchOpportunities(catalogState.catalog.opportunities, query);
  }, [catalogState, query]);

  const checkableEntries = useMemo(() => {
    if (catalogState.kind !== 'ready') return [];
    return buildDemoCheckableEntries(catalogState.catalog.opportunities);
  }, [catalogState]);

  const selected = useMemo<Opportunity | undefined>(() => {
    if (catalogState.kind !== 'ready' || selectedId === null) return undefined;
    return catalogState.catalog.opportunities.find((o) => o.id === selectedId);
  }, [catalogState, selectedId]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const handleCheckOpportunity = useCallback((id: string) => {
    setCheckerOpportunityId(id);
    setActiveTab('eligibility');
  }, []);

  return (
    <div className="app">
      <header className="app__header">
        <div className="app__title-row">
          <div>
            <h1>WaveHunter</h1>
            <p className="app__tagline">
              Check the rules. Keep the work yours. Evidence-grounded literary submission checking
              with local-only manuscript privacy.
            </p>
          </div>
          <span className="privacy-pill">Open Agentic Web Profile 0.2</span>
        </div>
      </header>

      {catalogState.kind === 'ready' && <DemoBanner note={catalogState.catalog.provenance.note} />}
      {catalogState.kind === 'ready' && <AgentWorkbench catalog={catalogState.catalog} />}

      {queryError !== null && (
        <div className="app__error" role="alert">
          Invalid filter parameters in the URL: {queryError}
        </div>
      )}

      {catalogState.kind === 'loading' && <p className="app__status">Loading catalog…</p>}

      {catalogState.kind === 'error' && (
        <div className="app__error" role="alert">
          <p>The catalog failed validation and could not be loaded.</p>
          <pre>{catalogState.message}</pre>
        </div>
      )}

      {catalogState.kind === 'ready' && (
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
              Discovery
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'eligibility'}
              className={`tab-btn ${activeTab === 'eligibility' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('eligibility')}
              data-testid="tab-eligibility"
            >
              Eligibility &amp; Word Count
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'scheduler'}
              className={`tab-btn ${activeTab === 'scheduler' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('scheduler')}
              data-testid="tab-scheduler"
            >
              Scheduler
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'nodes'}
              className={`tab-btn ${activeTab === 'nodes' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('nodes')}
              data-testid="tab-nodes"
            >
              Publisher Nodes
            </button>
          </nav>

          {activeTab === 'discovery' && (
            <>
              <FilterBar query={query} onChange={setQuery} />
              <div className="app__results">
                <div className="app__list">
                  <p className="app__count">
                    {opportunities.length} opportunity{opportunities.length === 1 ? '' : 'ies'}
                  </p>
                  {opportunities.length === 0 ? (
                    <p className="app__empty">No opportunities match the current filters.</p>
                  ) : (
                    <ul className="app__cards">
                      {opportunities.map((opportunity) => (
                        <li key={opportunity.id}>
                          <OpportunityCard
                            opportunity={opportunity}
                            selected={selectedId === opportunity.id}
                            onSelect={handleSelect}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="app__detail">
                  {selected === undefined ? (
                    <p className="app__empty">Select an opportunity to view its full detail.</p>
                  ) : (
                    <OpportunityDetail
                      opportunity={selected}
                      onClose={() => setSelectedId(null)}
                      onCheckEligibility={handleCheckOpportunity}
                    />
                  )}
                </div>
              </div>
            </>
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

          {activeTab === 'nodes' && (
            <div className="workspace-stack">
              <PublisherNodePanel />
            </div>
          )}
        </main>
      )}
    </div>
  );
}
