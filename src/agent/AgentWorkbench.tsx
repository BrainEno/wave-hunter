import { useEffect, useRef, useState } from 'react';
import type { Genre, OpportunityCatalog } from '../domain/opportunity';
import { isIsoInstant } from '../domain/validation';
import type { EligibilityReport } from '../eligibility/engine';
import {
  SPECULATIVE_SHORT_STORY_PROFILE,
  SYNTHETIC_AUTHOR_PROFILE,
  extractEligibilityEvidenceFromPeerArtifact,
  extractNormalizedEvidenceFromTrace,
  extractSchedulerEvidenceFromPeerArtifact,
  toCoreActionAuthorInput,
  validatePeerGuidelinesArtifact,
  verifyNormalizedEvidenceAgainstArtifact,
  type NormalizedPublisherEvidence,
  type PeerAuthorProfile,
} from './peerResult';
import type { NsdeployRuntime, RuntimeActionReceipt, RuntimeRunResult } from './runtimeContract';
import { isRuntimeTraceRecord } from './runtimeContract';
import {
  createRuntimeCoreActionStore,
  executeRegisteredCoreAction,
  registerWaveHunterActions,
  type MutableCoreActionStore,
} from './runtimeActions';
import { recordAudit, subscribeAudit, type SecurityAuditEntry } from './security/audit';
import { parsePeerNetworkUrl, type PeerTarget } from './security/originTrust';
import { setValidatedPeerLink } from './security/peerLinkPolicy';
import {
  fetchPeerArtifactJson,
  formatAttestation,
  stampEligibilityReport,
  type AttestedEligibilityReport,
} from './security/peerProvenance';
import { hardenRuntime, type HardenedRuntime } from './security/runtimeSecurity';
import type { ConsentRequestInfo, ConsentUiDecision } from './security/consentLedger';

interface AgentWorkbenchProps {
  readonly catalog: OpportunityCatalog;
  readonly realCatalog?: OpportunityCatalog;
  readonly initialAsOf?: string;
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

interface InternalDelegationState {
  readonly kind: 'idle' | 'running' | 'done' | 'error';
  readonly message: string;
  readonly delegatedToHelper?: boolean;
  readonly normalized?: NormalizedPublisherEvidence;
}

interface PeerState {
  readonly kind: 'idle' | 'running' | 'done' | 'error';
  readonly message: string;
  readonly attested?: AttestedEligibilityReport;
  readonly publicationName?: string;
  readonly normalizedEvidence?: NormalizedPublisherEvidence;
  readonly actionReceipt?: RuntimeActionReceipt;
  readonly evaluatedAsOf?: string;
}

type SupportedPeerSlot = 'fictional_publisher' | 'briarwood_speculative' | 'copper_harbor_poetry';

const SUPPORTED_PEER_SLOTS: readonly SupportedPeerSlot[] = [
  'fictional_publisher',
  'briarwood_speculative',
  'copper_harbor_poetry',
];

const DEFAULT_PEER_SLOT: SupportedPeerSlot = 'fictional_publisher';

const LOCAL_REQUEST =
  'Use the registered search_opportunities browser action with exactly this input: {"search":"","genre":"fiction","status":"open","type":"all","deadline":"all"}. Do not contact any peer network. Return only grounded results and say when no action receipt exists.';

const DETERMINISTIC_CHECK_REQUEST =
  'Use the registered check_eligibility browser action with exactly this input: {"opportunityId":"lantern-grove-fiction-demo","asOf":"2026-12-20T00:00:00.000Z","author":{"genre":"fiction","language":"en","wordCount":2000,"published":false,"simultaneousSubmissionsAllowed":true,"maximumFee":{"amount":5,"currency":"USD"},"aiUse":"none","rightsConstraints":[]}}. Do not contact any peer network and do not override deterministic rule outcomes.';

const INTERNAL_NORMALIZE_REQUEST =
  'Delegate to the internal publisher_evidence_normalizer helper agent to normalize the structured synthetic guidelines for Briarwood Speculative Quarterly without inventing missing rules or accepting manuscript text. Preserve source provenance, unknown fields, and any conflicts, and return its structured JSON.';

function buildPeerRequest(slot: SupportedPeerSlot): string {
  return `Call the ${slot} network and request its exact synthetic guideline record and evidence, then delegate the structured guidelines to the internal publisher_evidence_normalizer helper agent. This is a fictional browser interoperability fixture. Do not include, infer, or request manuscript text or private user context. Do not claim any facts not returned by that peer.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function detectPeerSlot(rawUrl: string): SupportedPeerSlot {
  try {
    const parsed = new URL(rawUrl.trim());
    const lastSegment = parsed.pathname
      .split('/')
      .filter((segment) => segment !== '')
      .at(-1);
    if (
      lastSegment !== undefined &&
      (SUPPORTED_PEER_SLOTS as readonly string[]).includes(lastSegment)
    ) {
      return lastSegment as SupportedPeerSlot;
    }
  } catch {
    /* fall through to default slot */
  }
  return DEFAULT_PEER_SLOT;
}

/** Validate a peer URL through the shared Origin Trust Policy parser. */
function parsePeerUrlInput(value: string): PeerTarget | undefined {
  const slot = detectPeerSlot(value);
  return parsePeerNetworkUrl(value, slot);
}

function peerUrlProblem(value: string): string | undefined {
  const errors: { path: string; message: string }[] = [];
  const slot = detectPeerSlot(value);
  const parsed = parsePeerNetworkUrl(value, slot, errors);
  if (parsed !== undefined) return undefined;
  return errors.map((error) => error.message).join(' ') || 'The peer URL was rejected.';
}

function readOptionalTestSlyData(): Readonly<Record<string, unknown>> | undefined {
  try {
    const raw = window.sessionStorage.getItem('wavehunter-test-sly-data');
    if (raw === null || raw.trim() === '') return undefined;
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : undefined;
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

function recommendedSlotForGenre(genre: Genre): {
  readonly slot: SupportedPeerSlot;
  readonly label: string;
} {
  if (genre === 'speculative') {
    return {
      slot: 'briarwood_speculative',
      label: 'Briarwood Speculative Quarterly (fictional speculative/fiction node)',
    };
  }
  if (genre === 'poetry') {
    return {
      slot: 'copper_harbor_poetry',
      label: 'Copper Harbor Poetry Review (fictional poetry node)',
    };
  }
  return {
    slot: 'fictional_publisher',
    label: 'Lantern Grove Literary Journal (fictional fiction node)',
  };
}

interface PendingAsk {
  readonly info: ConsentRequestInfo;
  readonly resolve: (decision: ConsentUiDecision) => void;
}

export function AgentWorkbench({
  catalog,
  realCatalog,
  initialAsOf,
}: AgentWorkbenchProps): React.ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const securityRef = useRef<HardenedRuntime | null>(null);
  const coreStoreRef = useRef<MutableCoreActionStore | null>(null);
  const registeredActionRefsRef = useRef<readonly string[]>([]);
  const pendingAskRef = useRef<PendingAsk | null>(null);
  // Concurrent consent requests are queued, never overwritten: replacing an
  // in-flight prompt would leave its promise unresolved (the runtime would
  // hang on a consent question nobody can answer).
  const askQueueRef = useRef<PendingAsk[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [hostCreated, setHostCreated] = useState(false);
  const [workbench, setWorkbench] = useState<WorkbenchState>({ status: 'loading', message: '' });
  const [localRun, setLocalRun] = useState<RunState>({ kind: 'idle', message: '' });
  const [internalRun, setInternalRun] = useState<InternalDelegationState>({
    kind: 'idle',
    message: '',
  });
  const [peerRun, setPeerRun] = useState<PeerState>({ kind: 'idle', message: '' });
  const [peerUrl, setPeerUrl] = useState('');
  const [evaluationAsOf, setEvaluationAsOf] = useState<string>(
    () => initialAsOf ?? new Date().toISOString(),
  );
  const [peerConsentShown, setPeerConsentShown] = useState(false);
  const [actionReceipt, setActionReceipt] = useState('');
  const [pendingAsk, setPendingAsk] = useState<ConsentRequestInfo | null>(null);
  const [grants, setGrants] = useState<string[]>([]);
  const [audit, setAudit] = useState<SecurityAuditEntry[]>([]);
  const [useWriterProfile, setUseWriterProfile] = useState(false);
  const [writerProfile, setWriterProfile] = useState<PeerAuthorProfile>(
    SPECULATIVE_SHORT_STORY_PROFILE,
  );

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
        const coreStore = createRuntimeCoreActionStore(catalog, realCatalog);
        coreStoreRef.current = coreStore;
        registeredActionRefsRef.current = registerWaveHunterActions(
          runtime,
          catalog,
          coreStore,
          realCatalog,
        );
        host.querySelector('.ns-inputbar')?.setAttribute('hidden', '');
        if (!cancelled) {
          setWorkbench({
            status: 'ready',
            message:
              'Official nsDeploy runtime loaded with WaveHunter origin trust, consent ledger, fetch guard, two-agent network, and four deterministic browser actions active. Free-form chat is disabled; the demo buttons send fixed, structural requests only.',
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
  }, [catalog, expanded, realCatalog, workbench.status]);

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

  async function runDeterministicCheck(): Promise<void> {
    const runtime = workbench.runtime;
    if (runtime === undefined) return;
    setLocalRun({
      kind: 'running',
      message: 'Requesting deterministic check_eligibility action proposal…',
    });
    setActionReceipt('');
    try {
      runtime.engine.resetHistory();
      const result = await runtime.engine.runTurn(DETERMINISTIC_CHECK_REQUEST);
      setLocalRun({ kind: 'done', message: result.text, result });
    } catch (error: unknown) {
      setLocalRun({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'The deterministic eligibility run failed.',
      });
    }
  }

  async function runInternalDelegation(): Promise<void> {
    const runtime = workbench.runtime;
    if (runtime === undefined) return;
    setInternalRun({
      kind: 'running',
      message: 'Delegating publisher evidence normalization to publisher_evidence_normalizer…',
    });
    const initialTraceLength = runtime.trace.events.length;
    try {
      runtime.engine.resetHistory();
      const result = await runtime.engine.runTurn(INTERNAL_NORMALIZE_REQUEST);
      const newEvents = runtime.trace.events.slice(initialTraceLength).filter(isRuntimeTraceRecord);
      const extracted = extractNormalizedEvidenceFromTrace(newEvents);
      if (!extracted.ok) {
        setInternalRun({
          kind: 'error',
          delegatedToHelper: false,
          message: `Internal evidence normalizer failed validation: ${extracted.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}. Response: ${result.text}`,
        });
        return;
      }
      setInternalRun({
        kind: 'done',
        delegatedToHelper: true,
        normalized: extracted.value,
        message: `Internal delegation verified: wave_hunter_assistant → publisher_evidence_normalizer (${extracted.value.normalizedEvidence.length} evidence items, ${extracted.value.unknownFields.length} unknown fields, ${extracted.value.conflicts.length} conflicts).\n${JSON.stringify(extracted.value, null, 2)}`,
      });
    } catch (error: unknown) {
      setInternalRun({
        kind: 'error',
        delegatedToHelper: false,
        message:
          error instanceof Error ? error.message : 'The internal helper delegation failed closed.',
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
          'Enter a valid HTTPS network URL ending in /fictional_publisher, /briarwood_speculative, or /copper_harbor_poetry.',
      });
      return;
    }
    const trimmedAsOf = evaluationAsOf.trim();
    if (!isIsoInstant(trimmedAsOf)) {
      setPeerRun({
        kind: 'error',
        message:
          'Evaluation timestamp (asOf) must be a valid ISO 8601 instant with timezone offset (for example, 2026-12-20T00:00:00.000Z).',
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
    const peerSlot = target.networkName as SupportedPeerSlot;
    try {
      runtime.engine.resetHistory();
      // Re-verify the peer on every consented run: drop the upstream compiled
      // session cache so the manifest (identity, policy) is re-fetched under
      // the active consent grant instead of silently reused.
      runtime.engine.registry?.cache.clear();
      // Pinned, policy-checked link target (never a raw setLink of arbitrary text).
      setValidatedPeerLink(topNetwork, peerSlot, target.href, security.policy);
      const slyData = readOptionalTestSlyData();
      const result = await runtime.engine.runTurn(
        buildPeerRequest(peerSlot),
        slyData !== undefined ? { slyData } : undefined,
      );
      const newTraceEvents = runtime.trace.events
        .slice(initialTraceLength)
        .filter(isRuntimeTraceRecord);
      const peerCallSucceeded = newTraceEvents.some(
        (event) =>
          event['kind'] === 'remote_call' &&
          event['phase'] === 'end' &&
          // Upstream trace events record peerOrigin as host (no scheme).
          event['peerOrigin'] === target.host &&
          event['status'] === 'ok',
      );
      const compositionLimitHit = newTraceEvents.find(
        (event) =>
          event['kind'] === 'composition_limit' ||
          event['kind'] === 'composition_skip' ||
          event['kind'] === 'cycle' ||
          event['status'] === 'error',
      );
      const textSignalsFailure =
        /composition guard|cycle was skipped|no circular call|max_steps|step limit|budget|exhausted|peer network failed|No synthetic guidelines were received/i.test(
          result.text,
        );
      if (!peerCallSucceeded || compositionLimitHit !== undefined || textSignalsFailure) {
        const limitDetail =
          compositionLimitHit !== undefined && typeof compositionLimitHit['reason'] === 'string'
            ? ` Composition guard: ${compositionLimitHit['reason']}.`
            : '';
        setPeerRun({
          kind: 'error',
          message: `The runtime did not record a successful call to ${target.origin}.${limitDetail} Its response was: ${result.text}`,
        });
        return;
      }

      // 1. Capture, parse, and schema-validate the actual structured output
      //    returned by the internal publisher_evidence_normalizer helper agent.
      const helperNormalized = extractNormalizedEvidenceFromTrace(newTraceEvents);
      if (!helperNormalized.ok) {
        setPeerRun({
          kind: 'error',
          message: `Internal evidence normalizer failed validation: ${helperNormalized.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }

      // 2. Fetch and schema-validate the canonical peer guidelines.json artifact.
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

      // 3. Enforce a lossless validation boundary between helper output and the
      //    canonical publisher artifact (reject missing, modified, or invented items).
      const losslessCheck = verifyNormalizedEvidenceAgainstArtifact(
        helperNormalized.value,
        peerPayload.value,
      );
      if (!losslessCheck.ok) {
        setPeerRun({
          kind: 'error',
          message: `Normalized evidence failed lossless verification against canonical peer artifact: ${losslessCheck.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }

      // 4. Register the validated peer opportunity along with both canonical
      //    eligibility evidence and validated scheduler evidence (never inventing
      //    missing fields such as response times).
      const coreStore = coreStoreRef.current;
      if (coreStore === null) {
        setPeerRun({
          kind: 'error',
          message: 'Deterministic action store is not initialized.',
        });
        return;
      }
      coreStore.registerValidatedPeerOpportunity(
        peerPayload.value.opportunity,
        extractEligibilityEvidenceFromPeerArtifact(peerPayload.value),
        extractSchedulerEvidenceFromPeerArtifact(peerPayload.value),
      );

      // 5. Execute the registered deterministic check_eligibility capability
      //    through the official nsDeploy ActionRegistry using the explicit asOf.
      const activeProfile = useWriterProfile ? writerProfile : SYNTHETIC_AUTHOR_PROFILE;
      const actionExecution = await executeRegisteredCoreAction<EligibilityReport>(
        runtime,
        registeredActionRefsRef.current,
        'check_eligibility',
        {
          opportunityId: peerPayload.value.opportunity.id,
          asOf: trimmedAsOf,
          maxEvidenceAgeDays: 365,
          author: toCoreActionAuthorInput(activeProfile),
        },
        `peer-eligibility:${result.turnId}`,
      );
      if (!actionExecution.ok) {
        setPeerRun({
          kind: 'error',
          message: `Registered check_eligibility action rejected peer evaluation: ${actionExecution.errors
            .map((item) => `${item.path}: ${item.message}`)
            .join('; ')}`,
        });
        return;
      }
      const eligibilityReport = actionExecution.value.output;
      const eligibilityReceipt = actionExecution.value.receipt;

      const attested = stampEligibilityReport(
        eligibilityReport,
        artifactResult.artifact.provenance,
      );
      setPeerRun({
        kind: 'done',
        attested,
        publicationName: peerPayload.value.publication.name,
        normalizedEvidence: helperNormalized.value,
        actionReceipt: eligibilityReceipt,
        evaluatedAsOf: trimmedAsOf,
        message: `${result.text}\nInternal helper agent verified: wave_hunter_assistant → publisher_evidence_normalizer (${helperNormalized.value.normalizedEvidence.length} evidence items, ${helperNormalized.value.unknownFields.length} unknown fields, ${helperNormalized.value.conflicts.length} conflicts).\nRegistered action receipt: ${eligibilityReceipt.action} (${eligibilityReceipt.requestId}, ${eligibilityReceipt.status}).\nEvaluated as of: ${trimmedAsOf}\n\nValidated published peer artifact; deterministic decision: ${eligibilityReport.decision}.\n${JSON.stringify(
          eligibilityReport,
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

  const parsedTarget = parsePeerUrlInput(peerUrl);
  const recommended = recommendedSlotForGenre(writerProfile.genre);

  return (
    <section className="agent-workbench" aria-labelledby="agent-workbench-title">
      <h2 id="agent-workbench-title">Browser agent demo</h2>
      <p>
        The agent runtime is loaded from the pinned upstream bundle with WaveHunter&apos;s origin
        trust policy, consent ledger, and cross-origin fetch guard. No manuscript upload or
        free-form prompt is enabled here; peer requests send only the fixed test message shown in
        the source. Publisher fixtures are fictional and must be hosted separately over HTTPS for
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
              <div className="agent-workbench__action-row">
                <button
                  type="button"
                  onClick={() => void runLocal()}
                  disabled={localRun.kind === 'running'}
                >
                  Run fixed local catalog request
                </button>
                <button
                  type="button"
                  onClick={() => void runDeterministicCheck()}
                  disabled={localRun.kind === 'running'}
                  data-testid="run-deterministic-check"
                >
                  Run deterministic eligibility check
                </button>
                <button
                  type="button"
                  onClick={() => void reviewAction()}
                  disabled={localRun.result === undefined}
                >
                  Review proposed site action
                </button>
                <button
                  type="button"
                  onClick={() => void runInternalDelegation()}
                  disabled={internalRun.kind === 'running'}
                  data-testid="run-internal-delegation"
                >
                  Run internal evidence normalization
                </button>
              </div>

              <details className="agent-workbench__writer-workflow" data-testid="writer-workflow">
                <summary>
                  Writer submission workflow: short speculative-fiction story (optional structured
                  attributes)
                </summary>
                <p>
                  Configure structured story metadata (no manuscript text). WaveHunter recommends{' '}
                  <strong>{recommended.label}</strong> (network slot <code>{recommended.slot}</code>
                  ) and evaluates returned guidelines deterministically after your consent.
                </p>
                <label className="agent-workbench__checkbox">
                  <input
                    type="checkbox"
                    checked={useWriterProfile}
                    onChange={(event) => setUseWriterProfile(event.currentTarget.checked)}
                    data-testid="use-writer-profile"
                  />
                  Evaluate cross-origin publisher guidelines using this story profile
                </label>
                <div className="agent-workbench__profile-grid">
                  <label>
                    Story genre
                    <select
                      value={writerProfile.genre}
                      onChange={(event) => {
                        const nextGenre = event.currentTarget.value as Genre;
                        setWriterProfile((prev) => ({
                          ...prev,
                          genre: nextGenre,
                        }));
                      }}
                      data-testid="writer-genre"
                    >
                      <option value="speculative">speculative</option>
                      <option value="fiction">fiction</option>
                      <option value="poetry">poetry</option>
                    </select>
                  </label>
                  <label>
                    Word count (computed locally)
                    <input
                      type="number"
                      min={0}
                      value={writerProfile.wordCount ?? 0}
                      onChange={(event) => {
                        const parsed = Number.parseInt(event.currentTarget.value, 10);
                        const nextWordCount =
                          Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
                        setWriterProfile((prev) => ({
                          ...prev,
                          wordCount: nextWordCount,
                        }));
                      }}
                      data-testid="writer-word-count"
                    />
                  </label>
                  <label>
                    Max submission fee (USD)
                    <input
                      type="number"
                      min={0}
                      value={writerProfile.maximumFee?.amount ?? 0}
                      onChange={(event) => {
                        const parsed = Number.parseFloat(event.currentTarget.value);
                        const nextFee =
                          Number.isFinite(parsed) && parsed >= 0
                            ? { amount: parsed, currency: 'USD' }
                            : null;
                        setWriterProfile((prev) => ({
                          ...prev,
                          maximumFee: nextFee,
                        }));
                      }}
                      data-testid="writer-max-fee"
                    />
                  </label>
                  <label className="agent-workbench__checkbox">
                    <input
                      type="checkbox"
                      checked={writerProfile.simultaneousSubmissionsAllowed === true}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setWriterProfile((prev) => ({
                          ...prev,
                          simultaneousSubmissionsAllowed: checked,
                        }));
                      }}
                      data-testid="writer-simultaneous"
                    />
                    Needs simultaneous submissions
                  </label>
                </div>
              </details>

              <label>
                Fictional peer network HTTPS URL
                <input
                  type="url"
                  value={peerUrl}
                  onChange={(event) => {
                    setPeerUrl(event.currentTarget.value);
                    setPeerConsentShown(false);
                  }}
                  placeholder="https://peer.example/briarwood_speculative"
                  autoComplete="off"
                />
              </label>
              <label>
                Evaluation timestamp (<code>asOf</code>, ISO 8601)
                <input
                  type="text"
                  value={evaluationAsOf}
                  onChange={(event) => {
                    setEvaluationAsOf(event.currentTarget.value);
                  }}
                  placeholder="2026-12-20T00:00:00.000Z"
                  autoComplete="off"
                  data-testid="evaluation-as-of"
                />
              </label>
              {peerUrl !== '' && peerUrlProblem(peerUrl) !== undefined && (
                <p className="agent-workbench__peer-error" role="note">
                  {peerUrlProblem(peerUrl)}
                </p>
              )}
              {peerConsentShown && parsedTarget !== undefined && (
                <div
                  className="agent-workbench__consent"
                  role="group"
                  aria-label="Peer contact consent"
                >
                  <p>
                    Contact <strong>{parsedTarget.origin}</strong> to run its exact{' '}
                    <strong>{parsedTarget.networkName}</strong> agent and retrieve its public
                    synthetic guidelines.json fixture. Only a fixed request for synthetic guidelines
                    will be sent. No catalog search text, manuscript, excerpt, identity, or private
                    context is sent. The runtime will ask for explicit consent before any
                    cross-origin request.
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
          {internalRun.message !== '' && (
            <pre
              className="agent-workbench__result"
              role={internalRun.kind === 'error' ? 'alert' : 'status'}
              data-testid="internal-delegation-result"
            >
              {internalRun.message}
            </pre>
          )}
          {peerRun.attested !== undefined &&
            peerRun.normalizedEvidence !== undefined &&
            peerRun.actionReceipt !== undefined &&
            peerRun.evaluatedAsOf !== undefined && (
              <PeerEligibilitySummary
                publicationName={peerRun.publicationName ?? peerRun.attested.report.opportunityId}
                attested={peerRun.attested}
                normalizedEvidence={peerRun.normalizedEvidence}
                actionReceipt={peerRun.actionReceipt}
                evaluatedAsOf={peerRun.evaluatedAsOf}
              />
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

interface PeerEligibilitySummaryProps {
  readonly publicationName: string;
  readonly attested: AttestedEligibilityReport;
  readonly normalizedEvidence: NormalizedPublisherEvidence;
  readonly actionReceipt: RuntimeActionReceipt;
  readonly evaluatedAsOf: string;
}

function PeerEligibilitySummary({
  publicationName,
  attested,
  normalizedEvidence,
  actionReceipt,
  evaluatedAsOf,
}: PeerEligibilitySummaryProps): React.ReactElement {
  const report: EligibilityReport = attested.report;
  const passCount = report.rules.filter((rule) => rule.status === 'pass').length;
  const failCount = report.rules.filter((rule) => rule.status === 'fail').length;
  const unknownCount = report.rules.filter((rule) => rule.status === 'unknown').length;

  return (
    <div className="agent-workbench__structured-report" data-testid="peer-structured-report">
      <h3>
        {publicationName} — Deterministic Eligibility: <span>{report.decision}</span>
      </h3>
      <p>
        Origin: <strong>{attested.provenance.peerOrigin}</strong> ·{' '}
        <strong>{attested.evidenceTrust}</strong> (sha256{' '}
        <code>{attested.provenance.sha256.slice(0, 12)}…</code>) · Normalized via internal{' '}
        <code>publisher_evidence_normalizer</code> (losslessly verified)
      </p>
      <p data-testid="peer-evaluated-as-of">
        Evaluated as of: <code>{evaluatedAsOf}</code>
      </p>
      <p data-testid="peer-action-receipt">
        Registered action receipt: <code>{actionReceipt.action}</code> ·{' '}
        <code>{actionReceipt.requestId}</code> · <strong>{actionReceipt.status}</strong>
      </p>
      <p>
        Rule summary: <strong>{passCount} pass</strong> · <strong>{failCount} fail</strong> ·{' '}
        <strong>{unknownCount} unknown</strong>
      </p>
      <ul className="agent-workbench__rule-list">
        {report.rules.map((rule) => (
          <li key={rule.ruleId} data-rule-status={rule.status}>
            <strong>[{rule.status.toUpperCase()}]</strong> <code>{rule.ruleId}</code>:{' '}
            {rule.explanation}
            {rule.officialSourceUrl !== null && (
              <div className="agent-workbench__rule-evidence">
                Source: <code>{rule.officialSourceUrl}</code>
                {rule.verificationTime !== null && ` (verified ${rule.verificationTime})`}
                {rule.excerpt !== null && <> — &ldquo;{rule.excerpt}&rdquo;</>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="agent-workbench__normalized-evidence" data-testid="peer-normalized-evidence">
        <h4>
          Validated normalized evidence ({normalizedEvidence.normalizedEvidence.length} records ·{' '}
          {normalizedEvidence.unknownFields.length} unknown · {normalizedEvidence.conflicts.length}{' '}
          conflicts)
        </h4>
        <ul className="agent-workbench__rule-list">
          {normalizedEvidence.normalizedEvidence.map((entry, index) => (
            <li key={`${entry.field}-${entry.sourceUrl}-${index}`}>
              <strong>{entry.field}</strong> = <code>{JSON.stringify(entry.value)}</code> [
              {entry.sourceType} · {entry.verificationStatus}]
              <div className="agent-workbench__rule-evidence">
                Source: <code>{entry.sourceUrl}</code> (verified {entry.verifiedAt}) — &ldquo;
                {entry.excerpt}&rdquo;
              </div>
            </li>
          ))}
        </ul>
        {normalizedEvidence.unknownFields.length > 0 && (
          <p>
            Preserved unknown fields: <code>{normalizedEvidence.unknownFields.join(', ')}</code>
          </p>
        )}
        {normalizedEvidence.conflicts.length > 0 && (
          <div>
            <p>Preserved conflicts:</p>
            <ul>
              {normalizedEvidence.conflicts.map((conflict, index) => (
                <li key={`${conflict.field}-${index}`}>
                  <code>{conflict.field}</code>: {conflict.reason} (
                  <code>{JSON.stringify(conflict.values)}</code>)
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
