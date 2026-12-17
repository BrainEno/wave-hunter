/**
 * WaveHunter discovery shell.
 *
 * Loads and validates the demo catalog at startup, exposes search/filter
 * controls, and renders a list with a detail panel. Filters are synchronized
 * with the URL query string and validated before they drive the data view.
 *
 * A second view hosts the official nsDeploy OAW runtime, which runs a real
 * two-agent network with grounded site actions and cross-origin peer
 * composition. The two views share the same page.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Opportunity, OpportunityCatalog } from './domain/opportunity';
import type { CatalogQuery } from './domain/catalog';
import { DEFAULT_QUERY, parseCatalogQuery, searchOpportunities } from './domain/catalog';
import { loadDemoCatalog } from './data/demoCatalog';
import { DemoBanner } from './components/Badges';
import { FilterBar } from './components/FilterBar';
import { OpportunityCard } from './components/OpportunityCard';
import { OpportunityDetail } from './components/OpportunityDetail';
import { OawPanel } from './components/OawPanel';

type CatalogState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly catalog: OpportunityCatalog }
  | { readonly kind: 'error'; readonly message: string };

type View = 'discover' | 'agent';

function queryToSearchParams(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim() !== '') params.set('q', query.search);
  if (query.genre !== 'all') params.set('genre', query.genre);
  if (query.status !== 'all') params.set('status', query.status);
  if (query.type !== 'all') params.set('type', query.type);
  if (query.deadline !== 'all') params.set('deadline', query.deadline);
  return params;
}

function initialView(): View {
  return new URL(window.location.href).searchParams.get('view') === 'agent' ? 'agent' : 'discover';
}

export function App(): React.ReactElement {
  const [catalogState, setCatalogState] = useState<CatalogState>({ kind: 'loading' });
  const [query, setQuery] = useState<CatalogQuery>(DEFAULT_QUERY);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => initialView());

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

  // Sync the active view into the URL (no history entry).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (view === 'agent') params.set('view', 'agent');
    else params.delete('view');
    const search = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search !== '' ? `?${search}` : ''}`,
    );
  }, [view]);

  const opportunities = useMemo<Opportunity[]>(() => {
    if (catalogState.kind !== 'ready') return [];
    return searchOpportunities(catalogState.catalog.opportunities, query);
  }, [catalogState, query]);

  const selected = useMemo<Opportunity | undefined>(() => {
    if (catalogState.kind !== 'ready' || selectedId === null) return undefined;
    return catalogState.catalog.opportunities.find((o) => o.id === selectedId);
  }, [catalogState, selectedId]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  return (
    <div className="app">
      <header className="app__header">
        <h1>WaveHunter</h1>
        <p className="app__tagline">
          Discover literary submission opportunities — source-grounded, with verification
          timestamps.
        </p>
        <nav className="app__tabs" aria-label="Views">
          <button
            type="button"
            className={view === 'discover' ? 'app__tab app__tab--active' : 'app__tab'}
            aria-current={view === 'discover' ? 'page' : undefined}
            onClick={() => setView('discover')}
          >
            Discover
          </button>
          <button
            type="button"
            className={view === 'agent' ? 'app__tab app__tab--active' : 'app__tab'}
            aria-current={view === 'agent' ? 'page' : undefined}
            onClick={() => setView('agent')}
          >
            Agent Runtime
          </button>
        </nav>
      </header>

      {catalogState.kind === 'ready' && <DemoBanner note={catalogState.catalog.provenance.note} />}

      {queryError !== null && (
        <div className="app__error" role="alert">
          Invalid filter parameters in the URL: {queryError}
        </div>
      )}

      {view === 'agent' ? (
        <OawPanel />
      ) : (
        <>
          {catalogState.kind === 'loading' && <p className="app__status">Loading catalog…</p>}

          {catalogState.kind === 'error' && (
            <div className="app__error" role="alert">
              <p>The catalog failed validation and could not be loaded.</p>
              <pre>{catalogState.message}</pre>
            </div>
          )}

          {catalogState.kind === 'ready' && (
            <main className="app__main">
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
                    <OpportunityDetail opportunity={selected} onClose={() => setSelectedId(null)} />
                  )}
                </div>
              </div>
            </main>
          )}
        </>
      )}
    </div>
  );
}
