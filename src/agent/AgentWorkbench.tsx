import { useEffect, useRef, useState } from 'react';
import type { OpportunityCatalog } from '../domain/opportunity';
import { validatePeerGuidelinesArtifact, evaluatePeerGuidelines } from './peerResult';
import type { ConsentInfo, NsdeployRuntime, RuntimeRunResult } from './runtimeContract';
import { isRuntimeTraceRecord } from './runtimeContract';
import { registerWaveHunterActions } from './runtimeActions';
import { createPeerConsentGate, fetchPeerJson, markPeerEvidenceUnverified } from './peerSecurity';

interface AgentWorkbenchProps {
  readonly catalog: OpportunityCatalog;
}

interface WorkbenchState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly message: string;
  readonly runtime?: NsdeployRuntime;
}

interface RunState {
  readonly kind: 'idle' | 'running' | 'done' | 'error';
  readonly message: string;
  readonly result?: RuntimeRunResult;
}

interface PeerState {
  readonly kind: 'idle' | 'running' | 'done' | 'error';
  readonly message: string;
}

const LOCAL_REQUEST =
  'Use the registered search_opportunities browser action with exactly this input: {"search":"","genre":"fiction","status":"open","type":"all","deadline":"all"}. Do not contact any peer network. Return only grounded results and say when no action receipt exists.';
const PEER_REQUEST =
  'Call the fictional_publisher network and request its exact synthetic guideline record and evidence. This is a fictional browser interoperability fixture. Do not include, infer, or request manuscript text or private user context. Do not claim any facts not returned by that peer.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safePeerUrl(value: string): URL | undefined {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== '' ||
      url.pathname.replace(/\/$/, '').split('/').at(-1) !== 'fictional_publisher'
    )
      return undefined;
    return url;
  } catch {
    return undefined;
  }
}

function proposalComponent(result: RuntimeRunResult): string | undefined {
  if (!isRecord(result.presentation) || !Array.isArray(result.presentation['components']))
    return undefined;
  for (const item of result.presentation['components']) {
    if (isRecord(item)) {
      const hasAction = item['kind'] === 'action' && typeof item['action'] === 'string';
      const hasFormActions =
        isRecord(item['submit']) &&
        Array.isArray(item['submit']['actions']) &&
        item['submit']['actions'].length > 0;
      if (hasAction || hasFormActions)
        return typeof item['id'] === 'string' ? item['id'] : 'welcome';
    }
  }
  return undefined;
}

export function AgentWorkbench({ catalog }: AgentWorkbenchProps): React.ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [hostCreated, setHostCreated] = useState(false);
  const [workbench, setWorkbench] = useState<WorkbenchState>({ status: 'loading', message: '' });
  const [localRun, setLocalRun] = useState<RunState>({ kind: 'idle', message: '' });
  const [peerRun, setPeerRun] = useState<PeerState>({ kind: 'idle', message: '' });
  const [peerUrl, setPeerUrl] = useState('');
  const [peerConsentShown, setPeerConsentShown] = useState(false);
  const peerConsentGate = useRef<ReturnType<typeof createPeerConsentGate> | undefined>(undefined);
  const [actionReceipt, setActionReceipt] = useState('');

  useEffect(() => {
    if (!expanded || hostRef.current === null || workbench.status !== 'loading') return;
    let cancelled = false;
    const host = hostRef.current;
    void (async () => {
      try {
        const runtimeModuleUrl = new URL('/runtime/index.js', window.location.origin).href;
        const runtimeModule: typeof import('/runtime/index.js') = await import(
          /* @vite-ignore */ runtimeModuleUrl
        );
        const runtime = await runtimeModule.boot(host);
        const interactiveConsent = runtime.engine.onConsent;
        runtime.engine.onConsent = async (info: ConsentInfo) => {
          const gate = peerConsentGate.current;
          if (gate === undefined || info.kind !== 'network' || gate.decide(info) !== 'allow')
            return 'decline';
          return interactiveConsent ? await interactiveConsent(info) : 'decline';
        };
        registerWaveHunterActions(runtime, catalog);
        host.querySelector('.ns-inputbar')?.setAttribute('hidden', '');
        if (!cancelled) {
          setWorkbench({
            status: 'ready',
            message:
              'Official nsDeploy runtime loaded. Free-form chat is disabled; the demo buttons send fixed, structural requests only.',
            runtime,
          });
        }
      } catch (error: unknown) {
        if (!cancelled) {
          setWorkbench({
            status: 'error',
            message:
              error instanceof Error ? error.message : 'The nsDeploy runtime failed to load.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalog, expanded, workbench.status]);

  async function runLocal(): Promise<void> {
    const runtime = workbench.runtime;
    if (runtime === undefined) return;
    setLocalRun({ kind: 'running', message: 'Running the fixed local action request…' });
    setActionReceipt('');
    try {
      const result = await runtime.engine.runTurn(LOCAL_REQUEST);
      setLocalRun({ kind: 'done', message: result.text, result });
    } catch (error: unknown) {
      setLocalRun({
        kind: 'error',
        message: error instanceof Error ? error.message : 'The local agent run failed.',
      });
    }
  }

  async function reviewAction(): Promise<void> {
    const runtime = workbench.runtime;
    const result = localRun.result;
    if (runtime === undefined || result === undefined) return;
    const componentId = proposalComponent(result);
    if (componentId === undefined) {
      setActionReceipt('No validated site-action proposal was returned; no action was executed.');
      return;
    }
    try {
      const receipts = await runtime.engine.submitActions({ turnId: result.turnId, componentId });
      setActionReceipt(
        receipts === null
          ? 'Action declined or cancelled. No successful receipt was recorded.'
          : JSON.stringify(receipts, null, 2),
      );
    } catch (error: unknown) {
      setActionReceipt(error instanceof Error ? error.message : 'Action execution failed closed.');
    }
  }

  async function runPeer(): Promise<void> {
    const runtime = workbench.runtime;
    const parsed = safePeerUrl(peerUrl);
    if (runtime === undefined || parsed === undefined) {
      setPeerRun({
        kind: 'error',
        message: 'Enter a valid HTTPS network URL ending in /fictional_publisher.',
      });
      return;
    }
    if (!peerConsentShown) {
      setPeerConsentShown(true);
      return;
    }
    setPeerRun({ kind: 'running', message: 'Starting the consent-gated peer delegation…' });
    const consentGate = createPeerConsentGate(parsed.origin);
    peerConsentGate.current = consentGate;
    consentGate.approveOnce();
    const initialTraceLength = runtime.trace.events.length;
    try {
      runtime.engine.resetHistory();
      runtime.engine.top?.network.setLink('fictional_publisher', parsed.href);
      const result = await runtime.engine.runTurn(PEER_REQUEST);
      const peerCallSucceeded = runtime.trace.events
        .slice(initialTraceLength)
        .filter(isRuntimeTraceRecord)
        .some(
          (event) =>
            event['kind'] === 'remote_call' &&
            event['phase'] === 'end' &&
            event['peerOrigin'] === parsed.host &&
            event['status'] === 'ok',
        );
      if (!peerCallSucceeded) {
        setPeerRun({
          kind: 'error',
          message: `The runtime did not record a successful call to ${parsed.origin}. Its response was: ${result.text}`,
        });
        return;
      }

      const artifactUrl = new URL('guidelines.json', new URL('./', parsed));
      if (artifactUrl.origin !== parsed.origin)
        throw new Error('Peer artifact origin changed unexpectedly.');
      const artifact: unknown = await fetchPeerJson(artifactUrl);
      const peerPayload = validatePeerGuidelinesArtifact(artifact);
      if (!peerPayload.ok) {
        setPeerRun({
          kind: 'error',
          message: `Peer artifact failed validation: ${peerPayload.errors.map((item) => `${item.path}: ${item.message}`).join('; ')}`,
        });
        return;
      }
      const eligibility = evaluatePeerGuidelines(
        {
          ...peerPayload.value,
          evidence: markPeerEvidenceUnverified(peerPayload.value.evidence),
        },
        new Date().toISOString(),
      );
      if (!eligibility.ok) {
        setPeerRun({
          kind: 'error',
          message: `Eligibility evaluation rejected peer data: ${eligibility.errors.map((item) => `${item.path}: ${item.message}`).join('; ')}`,
        });
        return;
      }
      setPeerRun({
        kind: 'done',
        message: `${result.text}\n\nValidated published peer artifact; deterministic decision: ${eligibility.value.decision}.\n${JSON.stringify(eligibility.value, null, 2)}`,
      });
    } catch (error: unknown) {
      setPeerRun({
        kind: 'error',
        message:
          error instanceof Error
            ? `${error.message} The peer call or artifact validation failed closed.`
            : 'The peer call or artifact validation failed closed.',
      });
    } finally {
      consentGate.revoke();
      if (peerConsentGate.current === consentGate) peerConsentGate.current = undefined;
    }
  }

  return (
    <section className="agent-workbench" aria-labelledby="agent-workbench-title">
      <h2 id="agent-workbench-title">Browser agent demo</h2>
      <p>
        The agent runtime is loaded from the pinned upstream bundle. No manuscript upload or
        free-form prompt is enabled here; peer requests send only the fixed test message shown in
        the source. The peer fixture is fictional and must be hosted separately over HTTPS for
        cross-origin tests.
      </p>
      <button
        type="button"
        disabled={expanded && workbench.status === 'loading'}
        onClick={() => {
          setExpanded((value) => !value);
          setHostCreated(true);
        }}
      >
        {expanded ? 'Close agent demo' : 'Load official nsDeploy runtime'}
      </button>
      {hostCreated && (
        <div
          className="agent-workbench__runtime"
          ref={hostRef}
          hidden={!expanded}
          aria-hidden={!expanded}
        />
      )}
      {expanded && (
        <>
          <p role="status">{workbench.message || 'Loading official runtime…'}</p>
          {workbench.status === 'ready' && (
            <div className="agent-workbench__controls">
              <button
                type="button"
                onClick={() => void runLocal()}
                disabled={localRun.kind === 'running'}
              >
                Run fixed local catalog request
              </button>
              <button
                type="button"
                onClick={() => void reviewAction()}
                disabled={localRun.result === undefined}
              >
                Review proposed site action
              </button>
              <label>
                Fictional peer network HTTPS URL
                <input
                  type="url"
                  value={peerUrl}
                  onChange={(event) => {
                    setPeerUrl(event.currentTarget.value);
                    setPeerConsentShown(false);
                  }}
                  placeholder="https://peer.example/fictional_publisher"
                  autoComplete="off"
                />
              </label>
              {peerConsentShown && safePeerUrl(peerUrl) !== undefined && (
                <div
                  className="agent-workbench__consent"
                  role="group"
                  aria-label="Peer contact consent"
                >
                  <p>
                    Contact <strong>{safePeerUrl(peerUrl)?.origin}</strong> to run its exact
                    fictional_publisher agent and retrieve its public synthetic guidelines.json
                    fixture. Only a fixed request for synthetic guidelines will be sent. No catalog
                    search text, manuscript, excerpt, identity, or private context is sent.
                  </p>
                  <button type="button" onClick={() => void runPeer()}>
                    Consent and run the fictional peer test
                  </button>
                  <button type="button" onClick={() => setPeerConsentShown(false)}>
                    Cancel
                  </button>
                </div>
              )}
              {!peerConsentShown && (
                <button
                  type="button"
                  onClick={() => void runPeer()}
                  disabled={peerRun.kind === 'running'}
                >
                  Review peer destination and purpose
                </button>
              )}
            </div>
          )}
          {workbench.status === 'error' && (
            <div role="alert">
              <p>Runtime error: {workbench.message}</p>
              <button
                type="button"
                onClick={() => setWorkbench({ status: 'loading', message: '' })}
              >
                Retry runtime load
              </button>
            </div>
          )}
          {localRun.message !== '' && (
            <pre className="agent-workbench__result">{localRun.message}</pre>
          )}
          {actionReceipt !== '' && <pre className="agent-workbench__result">{actionReceipt}</pre>}
          {peerRun.message !== '' && (
            <pre
              className="agent-workbench__result"
              role={peerRun.kind === 'error' ? 'alert' : 'status'}
            >
              {peerRun.message}
            </pre>
          )}
        </>
      )}
    </section>
  );
}
