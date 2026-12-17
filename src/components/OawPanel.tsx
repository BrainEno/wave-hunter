/**
 * OAW (Open Agentic Web) runtime panel.
 *
 * Hosts the official nsDeploy browser runtime (vendored under `public/runtime/`)
 * inside a WaveHunter-owned container. The runtime mounts its own agent chat UI,
 * loads `agent-manifest.json`, registers the grounded site actions, and exposes
 * real two-agent execution with cross-origin peer composition.
 *
 * The runtime is loaded by URL (a static asset) and is NOT managed by React
 * beyond the mount container — it owns its own DOM subtree. This component only
 * boots it once, reports status, and surfaces boot errors.
 */

import { useEffect, useRef, useState } from 'react';
import { bootRuntime } from '../oaw/bootRuntime';

type BootState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'booting' }
  | { readonly kind: 'ready'; readonly network: string; readonly frontMan: string }
  | { readonly kind: 'error'; readonly message: string };

/** Minimal shape of the runtime engine handle we read from. */
interface NsEngineHandle {
  readonly top?: {
    readonly network?: {
      readonly name?: string;
      findFrontMan?: () => string | undefined;
    };
    readonly base?: string;
  };
}

/** Read the runtime's mounted network name from the engine handle. */
function readNetworkInfo(engine: unknown): { network: string; frontMan: string } {
  const handle = engine as NsEngineHandle | null | undefined;
  const top = handle?.top;
  const network = top?.network?.name ?? 'wave_hunter';
  const frontMan = top?.network?.findFrontMan?.() ?? 'wave_hunter_assistant';
  return { network, frontMan };
}

export function OawPanel(): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<BootState>({ kind: 'idle' });
  const bootedRef = useRef(false);

  useEffect(() => {
    if (bootedRef.current || containerRef.current === null) return;
    bootedRef.current = true;
    setState({ kind: 'booting' });
    let cancelled = false;

    bootRuntime({
      elementId: 'oaw-runtime',
      customize: async ({ runtime }) => {
        if (cancelled) return;
        const info = readNetworkInfo(runtime.engine);
        setState({ kind: 'ready', network: info.network, frontMan: info.frontMan });
      },
    }).catch((error: unknown) => {
      if (cancelled) return;
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: 'error', message });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="oaw-panel" aria-label="Open Agentic Web agent runtime">
      <div className="oaw-panel__bar">
        <span className="oaw-panel__title">OAW Agent Runtime</span>
        <span className="oaw-panel__status">
          {state.kind === 'idle' && 'Starting…'}
          {state.kind === 'booting' && 'Loading runtime & manifest…'}
          {state.kind === 'ready' &&
            `Ready — network: ${state.network}, front man: ${state.frontMan}`}
          {state.kind === 'error' && (
            <span role="alert" className="oaw-panel__error">
              Runtime boot failed: {state.message}
            </span>
          )}
        </span>
      </div>
      <div id="oaw-runtime" ref={containerRef} className="oaw-panel__runtime" />
    </section>
  );
}
