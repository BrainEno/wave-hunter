import { useEffect, useRef, useState } from 'react';
import type { OpportunityCatalog } from '../domain/opportunity';
import { validatePeerGuidelinesArtifact, evaluatePeerGuidelines } from './peerResult';
import type { NsdeployRuntime, RuntimeRunResult } from './runtimeContract';
import { isRuntimeTraceRecord } from './runtimeContract';
import { registerWaveHunterActions } from './runtimeActions';
import { recordAudit, subscribeAudit, type SecurityAuditEntry } from './security/audit';
import { parsePeerNetworkUrl, type PeerTarget } from './security/originTrust';
import { setValidatedPeerLink } from './security/peerLinkPolicy';
import {
  fetchPeerArtifactJson,
  formatAttestation,
  stampEligibilityReport,
} from './security/peerProvenance';
import { hardenRuntime, type HardenedRuntime } from './security/runtimeSecurity';
import type { ConsentRequestInfo, ConsentUiDecision } from './security/consentLedger';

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

const PEER_NETWORK_NAME = 'fictional_publisher';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validate a peer URL through the shared Origin Trust Policy parser. */
function parsePeerUrlInput(value: string): PeerTarget | undefined {
  return parsePeerNetworkUrl(value, PEER_NETWORK_NAME);
}

function peerUrlProblem(value: string): string | undefined {
  const errors: { path: string; message: string }[] = [];
  const parsed = parsePeerNetworkUrl(value, PEER_NETWORK_NAME, errors);
  if (parsed !== undefined) return undefined;
  return errors.map((error) => error.message).join(' ') || 'The peer URL was rejected.';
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

interface PendingAsk {
  readonly info: ConsentRequestInfo;
  readonly resolve: (decision: ConsentUiDecision) => void;
}

export function AgentWorkbench({ catalog }: AgentWorkbenchProps): React.ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const securityRef = useRef<HardenedRuntime | null>(null);
  const pendingAskRef = useRef<PendingAsk | null>(null);
  // Concurrent consent requests are queued, never overwritten: replacing an
  // in-flight prompt would leave its promise unresolved (the runtime would
  // hang on a consent question nobody can answer).
  const askQueueRef = useRef<PendingAsk[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [hostCreated, setHostCreated] = useState(false);
  const [workbench, setWorkbench] = useState<WorkbenchState>({ status: 'loading', message: '' });
  const [localRun, setLocalRun] = useState<RunState>({ kind: 'idle', message: '' });
  const [peerRun, setPeerRun] = useState<PeerState>({ kind: 'idle', message: '' });
  const [peerUrl, setPeerUrl] = useState('');
  const [peerConsentShown, setPeerConsentShown] = useState(false);
  const [actionReceipt, setActionReceipt] = useState('');
  const [pendingAsk, setPendingAsk] = useState<ConsentRequestInfo | null>(null);
  const [grants, setGrants] = useState<string[]>([]);
  const [audit, setAudit] = useState<SecurityAuditEntry[]>([]);

  // Keep the grants list and the audit trail in sync with the security layer.
  useEffect(() => {
    const refreshGrants = (): void => {
      const ledger = securityRef.current?.ledger;
      if (ledger === undefined) return;
      setGrants(
        ledger.listActive().map((grant) => `${grant.peerOrigin} · ${grant.kind} · ${grant.scope}`),
      );
    };
    const unsubscribe = subscribeAudit((entry) => {
      setAudit((previous) => [entry, ...previous].slice(0, 40));
      if (entry.kind === 'grant' || entry.kind === 'revoke' || entry.kind === 'identity-change') {
        refreshGrants();
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    return () => {
      securityRef.current?.dispose();
      securityRef.current = null;
    };
  }, []);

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
        // Hard boundary layer: fetch guard, consent ledger, stored-link
        // sanitization, peer-identity binding. Installed before any turn runs.
        securityRef.current?.dispose();
        securityRef.current = hardenRuntime({
          runtime,
          onAskConsent: (info) =>
            new Promise<ConsentUiDecision>((resolve) => {
              askQueueRef.current = [...askQueueRef.current, { info, resolve }];
              if (pendingAskRef.current === null) showNextPendingAsk();
            }),
        });
        registerWaveHunterActions(runtime, catalog);
        host.querySelector('.ns-inputbar')?.setAttribute('hidden', '');
        if (!cancelled) {
          setWorkbench({
            status: 'ready',
            message:
              'Official nsDeploy runtime loaded with WaveHunter origin trust, consent ledger, and fetch guard active. Free-form chat is disabled; the demo buttons send fixed, structural requests only.',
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

  /**
   * Show the next queued consent prompt (if any). Called after each answer;
   * only uses refs and state setters, so a stale closure is harmless.
   */
  function showNextPendingAsk(): void {
    const [next, ...rest] = askQueueRef.current;
    askQueueRef.current = rest;
    pendingAskRef.current = next ?? null;
    setPendingAsk(next?.info ?? null);
  }

  function answerConsent(decision: ConsentUiDecision): void {
    const pending = pendingAskRef.current;
    pendingAskRef.current = null;
    setPendingAsk(null);
    recordAudit({
      kind: 'consent',
      allowed: decision !== 'decline',
      summary: `User answered the consent prompt: ${decision}.`,
      detail: { peerOrigin: pending?.info.peerOrigin ?? '' },
    });
    pending?.resolve(decision);
    showNextPendingAsk();
  }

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
    const security = securityRef.current;
    if (runtime === undefined || security === null) return;
    const target = parsePeerUrlInput(peerUrl);
    if (target === undefined) {
      setPeerRun({
        kind: 'error',
        message:
          peerUrlProblem(peerUrl) ??
          'Enter a valid HTTPS network URL ending in /fictional_publisher.',
      });
      return;
    }
    if (!peerConsentShown) {
      // Step 1: show exactly what will be sent before any network activity.
      setPeerConsentShown(true);
      return;
    }
    setPeerRun({ kind: 'running', message: 'Starting the consent-gated peer delegation…' });
    const initialTraceLength = runtime.trace.events.length;
    const topNetwork = runtime.engine.top?.network;
    if (topNetwork === undefined || topNetwork === null) {
      setPeerRun({ kind: 'error', message: 'The runtime top network is not loaded.' });
      return;
    }
    try {
      runtime.engine.resetHistory();
      // Re-verify the peer on every consented run: drop the upstream compiled
      // session cache so the manifest (identity, policy) is re-fetched under
      // the active consent grant instead of silently reused.
      runtime.engine.registry?.cache.clear();
      // Pinned, policy-checked link target (never a raw setLink of arbitrary text).
      setValidatedPeerLink(topNetwork, PEER_NETWORK_NAME, target.href, security.policy);
      const result = await runtime.engine.runTurn(PEER_REQUEST);
      const peerCallSucceeded = runtime.trace.events
        .slice(initialTraceLength)
        .filter(isRuntimeTraceRecord)
        .some(
          (event) =>
            event['kind'] === 'remote_call' &&
            event['phase'] === 'end' &&
            // Upstream trace events record peerOrigin as host (no scheme).
            event['peerOrigin'] === target.host &&
            event['status'] === 'ok',
        );
      if (!peerCallSucceeded) {
        setPeerRun({
          kind: 'error',
          message: `The runtime did not record a successful call to ${target.origin}. Its response was: ${result.text}`,
        });
        return;
      }

      const artifactUrl = new URL('guidelines.json', new URL('./', target.href));
      if (artifactUrl.origin !== target.origin)
        throw new Error('Peer artifact origin changed unexpectedly.');
      const artifactResult = await fetchPeerArtifactJson(artifactUrl, {
        expectedOrigin: target.origin,
      });
      if (!artifactResult.ok) {
        setPeerRun({
          kind: 'error',
          message: `Peer artifact rejected: ${artifactResult.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }
      const peerPayload = validatePeerGuidelinesArtifact(artifactResult.artifact.value);
      if (!peerPayload.ok) {
        setPeerRun({
          kind: 'error',
          message: `Peer artifact failed validation: ${peerPayload.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }
      const eligibility = evaluatePeerGuidelines(peerPayload.value, new Date().toISOString());
      if (!eligibility.ok) {
        setPeerRun({
          kind: 'error',
          message: `Eligibility evaluation rejected peer data: ${eligibility.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }
      const attested = stampEligibilityReport(
        eligibility.value,
        artifactResult.artifact.provenance,
      );
      setPeerRun({
        kind: 'done',
        message: `${result.text}\n\nValidated published peer artifact; deterministic decision: ${eligibility.value.decision}.\n${JSON.stringify(
          eligibility.value,
          null,
          2,
        )}\n\n${formatAttestation(attested)}`,
      });
    } catch (error: unknown) {
      setPeerRun({
        kind: 'error',
        message:
          error instanceof Error
            ? `${error.message} The peer call or artifact validation failed closed.`
            : 'The peer call or artifact validation failed closed.',
      });
    }
  }

  return (
    <section className="agent-workbench" aria-labelledby="agent-workbench-title">
      <h2 id="agent-workbench-title">Browser agent demo</h2>
      <p>
        The agent runtime is loaded from the pinned upstream bundle with WaveHunter&apos;s origin
        trust policy, consent ledger, and cross-origin fetch guard. No manuscript upload or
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
              {peerUrl !== '' && peerUrlProblem(peerUrl) !== undefined && (
                <p className="agent-workbench__peer-error" role="note">
                  {peerUrlProblem(peerUrl)}
                </p>
              )}
              {peerConsentShown && parsePeerUrlInput(peerUrl) !== undefined && (
                <div
                  className="agent-workbench__consent"
                  role="group"
                  aria-label="Peer contact consent"
                >
                  <p>
                    Contact <strong>{parsePeerUrlInput(peerUrl)?.origin}</strong> to run its exact
                    fictional_publisher agent and retrieve its public synthetic guidelines.json
                    fixture. Only a fixed request for synthetic guidelines will be sent. No catalog
                    search text, manuscript, excerpt, identity, or private context is sent. The
                    runtime will ask for explicit consent before any cross-origin request.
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
            <pre className="agent-workbench__result" data-testid="local-result">
              {localRun.message}
            </pre>
          )}
          {actionReceipt !== '' && (
            <pre className="agent-workbench__result" data-testid="action-receipt">
              {actionReceipt}
            </pre>
          )}
          {peerRun.message !== '' && (
            <pre
              className="agent-workbench__result"
              role={peerRun.kind === 'error' ? 'alert' : 'status'}
              data-testid="peer-result"
            >
              {peerRun.message}
            </pre>
          )}
          {pendingAsk !== null && (
            <div
              className="agent-workbench__consent-dialog"
              role="dialog"
              aria-label="Explicit peer consent"
              data-testid="consent-dialog"
            >
              <h3>Allow contact with this peer?</h3>
              <p>
                Origin: <strong>{pendingAsk.peerOrigin}</strong>
                <br />
                Capability: <strong>{pendingAsk.kind ?? 'network'}</strong>
                {pendingAsk.peerLabel !== undefined && (
                  <>
                    <br />
                    Label: {pendingAsk.peerLabel}
                  </>
                )}
              </p>
              {pendingAsk.requestText !== undefined && (
                <pre className="agent-workbench__consent-request">
                  {pendingAsk.requestText.slice(0, 240)}
                </pre>
              )}
              <div className="agent-workbench__consent-actions">
                <button
                  type="button"
                  data-testid="consent-allow-once"
                  onClick={() => answerConsent('allow-once')}
                >
                  Allow once
                </button>
                <button
                  type="button"
                  data-testid="consent-allow-session"
                  onClick={() => answerConsent('allow-session')}
                >
                  Allow for this session
                </button>
                <button
                  type="button"
                  className="agent-workbench__consent-decline"
                  data-testid="consent-decline"
                  onClick={() => answerConsent('decline')}
                >
                  Decline
                </button>
              </div>
            </div>
          )}
          {workbench.status === 'ready' && (
            <div className="agent-workbench__security" data-testid="peer-grants">
              <h3>Active peer grants</h3>
              {grants.length === 0 ? (
                <p>No peer origins are currently authorized.</p>
              ) : (
                <ul>
                  {grants.map((grant) => (
                    <li key={grant}>{grant}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                data-testid="revoke-grants"
                onClick={() => {
                  securityRef.current?.ledger.revokeAll();
                }}
              >
                Revoke all peer grants
              </button>
              <details className="agent-workbench__audit">
                <summary>Security audit log</summary>
                <ol data-testid="security-audit" reversed>
                  {audit.map((entry, index) => (
                    <li key={`${entry.at}-${index}`}>
                      <span className={entry.allowed ? 'audit-ok' : 'audit-blocked'}>
                        {entry.allowed ? 'ALLOW' : 'DENY'}
                      </span>{' '}
                      [{entry.kind}] {entry.summary}
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          )}
        </>
      )}
    </section>
  );
}
