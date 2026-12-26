import { useEffect, useRef, useState } from 'react';
import type { Genre, OpportunityCatalog } from '../domain/opportunity';
import { isIsoInstant } from '../domain/validation';
import type { EligibilityReport } from '../eligibility/engine';
import { useI18n } from '../i18n/I18nContext';
import { attachNsDeployLocalizer } from './nsDeployLocalizer';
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
  const { locale: activeLocale } = useI18n();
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
    if (!expanded || hostRef.current === null) return;
    return attachNsDeployLocalizer(hostRef.current, activeLocale);
  }, [expanded, workbench.status, activeLocale]);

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

  const { t, locale } = useI18n();
  const parsedTarget = parsePeerUrlInput(peerUrl);
  const recommended = recommendedSlotForGenre(writerProfile.genre);
  const statusPillLabel =
    workbench.status === 'ready'
      ? t('agentDemo.statusReady')
      : workbench.status === 'loading'
        ? t('agentDemo.statusLoading')
        : workbench.status === 'error'
          ? t('agentDemo.statusError')
          : t('agentDemo.statusIdle');
  const statusMessage =
    workbench.status === 'ready' && locale === 'zh-CN'
      ? t('agentDemo.loadedStatus')
      : workbench.message || t('agentDemo.loading');

  return (
    <section
      className="agent-workbench"
      aria-labelledby="agent-workbench-title"
      data-testid="agent-workbench"
    >
      <div className="agent-workbench__header">
        <div className="agent-workbench__heading">
          <div className="agent-workbench__title-row">
            <span className="agent-workbench__kicker">{t('agentDemo.kicker')}</span>
            <span
              className={`agent-workbench__status-pill agent-workbench__status-pill--${workbench.status}`}
            >
              {statusPillLabel}
            </span>
          </div>
          <h2 id="agent-workbench-title" className="agent-workbench__title">
            {t('agentDemo.title')}
          </h2>
          <p className="agent-workbench__subtitle">{t('agentDemo.subtitle')}</p>
        </div>
        <div className="agent-workbench__header-actions">
          <button
            type="button"
            className={`btn ${expanded ? 'btn--ghost' : 'btn--primary'} agent-workbench__toggle`}
            disabled={expanded && workbench.status === 'loading'}
            onClick={() => {
              setExpanded((value) => !value);
              setHostCreated(true);
            }}
          >
            {expanded ? t('agentDemo.closeButton') : t('agentDemo.loadButton')}
          </button>
        </div>
      </div>
      {hostCreated && (
        <div
          className="agent-workbench__runtime"
          ref={hostRef}
          hidden={!expanded}
          aria-hidden={!expanded}
        />
      )}
      {expanded && (
        <div className="agent-workbench__body">
          <p className="agent-workbench__status-bar" role="status">
            {statusMessage}
          </p>
          {workbench.status === 'error' && (
            <div className="agent-workbench__error-box" role="alert">
              <p>
                {t('agentDemo.runtimeErrorPrefix')} {workbench.message}
              </p>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setWorkbench({ status: 'loading', message: '' })}
              >
                {t('agentDemo.retryLoad')}
              </button>
            </div>
          )}
          <div className="agent-workbench__console">
            <div className="agent-workbench__pane agent-workbench__pane--primary">
              {workbench.status === 'ready' && (
                <div className="agent-workbench__controls">
                  <div className="agent-workbench__section">
                    <h3 className="agent-workbench__section-title">
                      {t('agentDemo.localSectionTitle')}
                    </h3>
                    <div className="agent-workbench__action-row">
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => void runLocal()}
                        disabled={localRun.kind === 'running'}
                      >
                        {t('agentDemo.runLocal')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => void runDeterministicCheck()}
                        disabled={localRun.kind === 'running'}
                        data-testid="run-deterministic-check"
                      >
                        {t('agentDemo.runDeterministic')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => void reviewAction()}
                        disabled={localRun.result === undefined}
                      >
                        {t('agentDemo.reviewAction')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => void runInternalDelegation()}
                        disabled={internalRun.kind === 'running'}
                        data-testid="run-internal-delegation"
                      >
                        {t('agentDemo.runInternal')}
                      </button>
                    </div>
                  </div>

                  <details
                    className="agent-workbench__writer-workflow"
                    data-testid="writer-workflow"
                  >
                    <summary>{t('agentDemo.workflowSummary')}</summary>
                    <p>
                      {t('agentDemo.workflowLead')} <strong>{recommended.label}</strong> (
                      {t('agentDemo.workflowSlotPrefix')} <code>{recommended.slot}</code>){' '}
                      {t('agentDemo.workflowTail')}
                    </p>
                    <label className="agent-workbench__checkbox">
                      <input
                        type="checkbox"
                        checked={useWriterProfile}
                        onChange={(event) => setUseWriterProfile(event.currentTarget.checked)}
                        data-testid="use-writer-profile"
                      />
                      {t('agentDemo.useProfileLabel')}
                    </label>
                    <div className="agent-workbench__profile-grid">
                      <label className="agent-workbench__field">
                        <span>{t('agentDemo.genreLabel')}</span>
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
                          <option value="speculative">{t('agentDemo.genreSpeculative')}</option>
                          <option value="fiction">{t('agentDemo.genreFiction')}</option>
                          <option value="poetry">{t('agentDemo.genrePoetry')}</option>
                        </select>
                      </label>
                      <label className="agent-workbench__field">
                        <span>{t('agentDemo.wordCountLabel')}</span>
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
                      <label className="agent-workbench__field">
                        <span>{t('agentDemo.maxFeeLabel')}</span>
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
                        {t('agentDemo.simultaneousLabel')}
                      </label>
                    </div>
                  </details>

                  <div className="agent-workbench__section">
                    <h3 className="agent-workbench__section-title">
                      {t('agentDemo.peerSectionTitle')}
                    </h3>
                    <div className="agent-workbench__peer-inputs">
                      <label className="agent-workbench__field">
                        <span>{t('agentDemo.peerUrlLabel')}</span>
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
                      <label className="agent-workbench__field">
                        <span>
                          {t('agentDemo.asOfLabel')} (<code>asOf</code>, {t('agentDemo.asOfHint')})
                        </span>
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
                    </div>
                    {peerUrl !== '' && peerUrlProblem(peerUrl) !== undefined && (
                      <p className="agent-workbench__peer-error" role="note">
                        {peerUrlProblem(peerUrl)}
                      </p>
                    )}
                    {peerConsentShown && parsedTarget !== undefined && (
                      <div
                        className="agent-workbench__consent"
                        role="group"
                        aria-label={t('agentDemo.consentGroupLabel')}
                      >
                        <p>
                          {t('agentDemo.consentLead')} <strong>{parsedTarget.origin}</strong>{' '}
                          {t('agentDemo.consentMid')} <strong>{parsedTarget.networkName}</strong>{' '}
                          {t('agentDemo.consentBody')}
                        </p>
                        <div className="agent-workbench__consent-actions">
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => void runPeer()}
                          >
                            {t('agentDemo.consentAndRun')}
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost"
                            onClick={() => setPeerConsentShown(false)}
                          >
                            {t('agentDemo.cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                    {!peerConsentShown && (
                      <div className="agent-workbench__peer-actions">
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={() => void runPeer()}
                          disabled={peerRun.kind === 'running'}
                        >
                          {t('agentDemo.reviewPeer')}
                        </button>
                      </div>
                    )}
                  </div>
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
                    publicationName={
                      peerRun.publicationName ?? peerRun.attested.report.opportunityId
                    }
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
                  aria-label={t('agentDemo.dialogLabel')}
                  data-testid="consent-dialog"
                >
                  <h3>{t('agentDemo.dialogTitle')}</h3>
                  <p>
                    {t('agentDemo.dialogOrigin')} <strong>{pendingAsk.peerOrigin}</strong>
                    <br />
                    {t('agentDemo.dialogCapability')}{' '}
                    <strong>{pendingAsk.kind ?? 'network'}</strong>
                    {pendingAsk.peerLabel !== undefined && (
                      <>
                        <br />
                        {t('agentDemo.dialogLabelField')} {pendingAsk.peerLabel}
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
                      className="btn btn--primary"
                      data-testid="consent-allow-once"
                      onClick={() => answerConsent('allow-once')}
                    >
                      {t('agentDemo.allowOnce')}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      data-testid="consent-allow-session"
                      onClick={() => answerConsent('allow-session')}
                    >
                      {t('agentDemo.allowSession')}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost agent-workbench__consent-decline"
                      data-testid="consent-decline"
                      onClick={() => answerConsent('decline')}
                    >
                      {t('agentDemo.decline')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {workbench.status === 'ready' && (
              <aside className="agent-workbench__pane agent-workbench__pane--security">
                <div className="agent-workbench__security" data-testid="peer-grants">
                  <div className="agent-workbench__security-head">
                    <h3>{t('agentDemo.grantsTitle')}</h3>
                    <button
                      type="button"
                      className="btn btn--ghost agent-workbench__revoke-btn"
                      data-testid="revoke-grants"
                      onClick={() => {
                        securityRef.current?.ledger.revokeAll();
                      }}
                    >
                      {t('agentDemo.revokeGrants')}
                    </button>
                  </div>
                  {grants.length === 0 ? (
                    <p className="agent-workbench__muted">{t('agentDemo.grantsEmpty')}</p>
                  ) : (
                    <ul className="agent-workbench__grants-list">
                      {grants.map((grant) => (
                        <li key={grant}>
                          <code>{grant}</code>
                        </li>
                      ))}
                    </ul>
                  )}
                  <details className="agent-workbench__audit">
                    <summary>{t('agentDemo.auditLog')}</summary>
                    <ol data-testid="security-audit" reversed>
                      {audit.map((entry, index) => (
                        <li key={`${entry.at}-${index}`}>
                          <span className={entry.allowed ? 'audit-ok' : 'audit-blocked'}>
                            {entry.allowed ? t('agentDemo.auditAllow') : t('agentDemo.auditDeny')}
                          </span>{' '}
                          [{entry.kind}] {entry.summary}
                        </li>
                      ))}
                    </ol>
                  </details>
                </div>
              </aside>
            )}
          </div>
        </div>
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
  const { t } = useI18n();
  const report: EligibilityReport = attested.report;
  const passCount = report.rules.filter((rule) => rule.status === 'pass').length;
  const failCount = report.rules.filter((rule) => rule.status === 'fail').length;
  const unknownCount = report.rules.filter((rule) => rule.status === 'unknown').length;

  return (
    <div className="agent-workbench__structured-report" data-testid="peer-structured-report">
      <h3>
        {publicationName} — {t('agentDemo.reportTitleSuffix')} <span>{report.decision}</span>
      </h3>
      <p>
        {t('agentDemo.reportOrigin')} <strong>{attested.provenance.peerOrigin}</strong> ·{' '}
        <strong>{attested.evidenceTrust}</strong> (sha256{' '}
        <code>{attested.provenance.sha256.slice(0, 12)}…</code>) ·{' '}
        {t('agentDemo.reportNormalizedVia')} <code>publisher_evidence_normalizer</code>{' '}
        {t('agentDemo.reportLossless')}
      </p>
      <p data-testid="peer-evaluated-as-of">
        {t('agentDemo.reportEvaluatedAsOf')} <code>{evaluatedAsOf}</code>
      </p>
      <p data-testid="peer-action-receipt">
        {t('agentDemo.reportActionReceipt')} <code>{actionReceipt.action}</code> ·{' '}
        <code>{actionReceipt.requestId}</code> · <strong>{actionReceipt.status}</strong>
      </p>
      <p>
        {t('agentDemo.reportRuleSummary')}{' '}
        <strong>
          {passCount} {t('agentDemo.reportPass')}
        </strong>{' '}
        ·{' '}
        <strong>
          {failCount} {t('agentDemo.reportFail')}
        </strong>{' '}
        ·{' '}
        <strong>
          {unknownCount} {t('agentDemo.reportUnknown')}
        </strong>
      </p>
      <ul className="agent-workbench__rule-list">
        {report.rules.map((rule) => (
          <li key={rule.ruleId} data-rule-status={rule.status}>
            <strong>[{rule.status.toUpperCase()}]</strong> <code>{rule.ruleId}</code>:{' '}
            {rule.explanation}
            {rule.officialSourceUrl !== null && (
              <div className="agent-workbench__rule-evidence">
                {t('agentDemo.reportSource')} <code>{rule.officialSourceUrl}</code>
                {rule.verificationTime !== null &&
                  ` (${t('agentDemo.reportVerified')} ${rule.verificationTime})`}
                {rule.excerpt !== null && <> — &ldquo;{rule.excerpt}&rdquo;</>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="agent-workbench__normalized-evidence" data-testid="peer-normalized-evidence">
        <h4>
          {t('agentDemo.reportNormalizedHeading')} ({normalizedEvidence.normalizedEvidence.length}{' '}
          {t('agentDemo.reportRecords')} · {normalizedEvidence.unknownFields.length}{' '}
          {t('agentDemo.reportUnknown')} · {normalizedEvidence.conflicts.length}{' '}
          {t('agentDemo.reportConflicts')})
        </h4>
        <ul className="agent-workbench__rule-list">
          {normalizedEvidence.normalizedEvidence.map((entry, index) => (
            <li key={`${entry.field}-${entry.sourceUrl}-${index}`}>
              <strong>{entry.field}</strong> = <code>{JSON.stringify(entry.value)}</code> [
              {entry.sourceType} · {entry.verificationStatus}]
              <div className="agent-workbench__rule-evidence">
                {t('agentDemo.reportSource')} <code>{entry.sourceUrl}</code> (
                {t('agentDemo.reportVerified')} {entry.verifiedAt}) — &ldquo;
                {entry.excerpt}&rdquo;
              </div>
            </li>
          ))}
        </ul>
        {normalizedEvidence.unknownFields.length > 0 && (
          <p>
            {t('agentDemo.reportUnknownFields')}{' '}
            <code>{normalizedEvidence.unknownFields.join(', ')}</code>
          </p>
        )}
        {normalizedEvidence.conflicts.length > 0 && (
          <div>
            <p>{t('agentDemo.reportConflictsHeading')}</p>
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
