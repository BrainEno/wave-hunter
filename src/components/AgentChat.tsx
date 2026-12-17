/**
 * AgentChat — mounts the official nsDeploy browser runtime UI inside WaveHunter.
 *
 * This is additive to the existing discovery shell: the catalog UI stays
 * untouched, and this panel renders the runtime's own CRUSE chat + consent +
 * action-review + execution-trace surfaces via `mountApp`.
 *
 * Wiring (Priority A):
 * - create an Engine bound to this origin and load the published manifest +
 *   network (`engine.loadTop()` → /agent-manifest.json + wave_hunter.network.json).
 * - register WaveHunter-owned site actions (search_opportunities, get_opportunity)
 *   over the demo catalog via `engine.actions.register`.
 * - mount `mountApp` into an empty container so React never manages the runtime's
 *   DOM; the runtime owns chat, consent dialogs, action review, BYOK settings and
 *   the execution trace.
 * - expose `window.__nsweb` for debugging/e2e.
 *
 * The runtime (runtime/) is third-party code imported as-is (ADR-0004) and is
 * intentionally outside WaveHunter's strict TS/lint surface.
 */

import { useEffect, useRef, useState } from 'react';
import type { Opportunity } from '../domain/opportunity';
import { loadDemoCatalog } from '../data/demoCatalog';
import { createEngineAndLoadTop, registerSiteActions } from '../agent/nsdeploy-integration';

export function AgentChat(): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const run = async () => {
      try {
        setStatus('loading');
        setError(null);

        const catalogResult = loadDemoCatalog();
        if (!catalogResult.ok) {
          throw new Error(
            `Demo catalog failed validation: ${catalogResult.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
          );
        }
        const catalog: readonly Opportunity[] = catalogResult.value.opportunities;

        const loaded = await createEngineAndLoadTop();
        if (!loaded.ok || !loaded.ctx) {
          throw new Error(
            `Failed to load agent runtime: ${(loaded.errors ?? []).join('; ') || 'unknown error'}`,
          );
        }
        const { engine, trace, manifest } = loaded.ctx;

        // Register WaveHunter-owned site actions over the demo catalog.
        const { names, refs } = registerSiteActions(engine, catalog);
        if (cancelled) return;
        console.debug('[wave-hunter/agent] registered site actions', { names, refs });

        // Mount the runtime's CRUSE UI into this container. React renders an
        // empty div; mountApp takes over its innerHTML and owns the surface.
        const { mountApp } = await import('/runtime/ui.js');
        mountApp(container, { engine, trace, manifest });

        if (cancelled) return;
        // Expose for debugging and Playwright e2e tests.
        (window as unknown as { __nsweb?: { engine: unknown; trace: unknown } }).__nsweb = {
          engine,
          trace,
        };

        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="app__section app__section--agent" aria-label="Agent chat">
      <div className="app__section-header">
        <h2>Agent chat</h2>
        <p className="app__section-note">
          Powered by the official nsDeploy browser runtime (imported as-is). The assistant answers
          from grounded tool results, asks before contacting any peer origin, and runs site actions
          only after you review them.
        </p>
      </div>

      {status === 'loading' && <p className="app__status">Loading agent runtime…</p>}
      {status === 'error' && (
        <div className="app__error app__agent-error" role="alert">
          <p>The agent runtime could not be started.</p>
          <pre>{error}</pre>
        </div>
      )}
      {status === 'ready' || status === 'loading' ? (
        <div ref={containerRef} id="wh-agent" data-wh-agent />
      ) : null}
    </section>
  );
}
