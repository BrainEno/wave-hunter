/**
 * Composition point: harden a booted nsDeploy runtime with WaveHunter's
 * peer-communication security layer.
 *
 * Order matters and is deliberate:
 * 1. Read the loaded top manifest for the published `peer_policy.deny_origins`
 *    and the configured LLM router origins (services, not peers).
 * 2. Build the Origin Trust Policy (deny-by-default for peers).
 * 3. Install the fetch guard **before** any turn runs, so every cross-origin
 *    fetch the runtime makes is policy-checked, redirect-hardened and
 *    credential-stripped.
 * 4. Sanitize stored peer links so stale persisted trust cannot re-arm.
 * 5. Replace the engine's consent hook with the explicit consent ledger and
 *    wire grants into the policy (a consented origin becomes fetchable).
 * 6. Bind observed peer identities from the runtime trace, invalidating grants
 *    when a peer's published identity changes.
 *
 * The vendored runtime is not modified; every control lives in this layer.
 */

import { validateAgentManifest } from '../agentNetwork';
import type { NsdeployRuntime } from '../runtimeContract';
import { recordAudit } from './audit';
import { installFetchGuard, type FetchGuard } from './fetchGuard';
import { ConsentLedger, type ConsentRequestInfo, type ConsentUiDecision } from './consentLedger';
import { OriginTrustPolicy, normalizeOrigin } from './originTrust';
import { sanitizeStoredPeerLinks } from './peerLinkPolicy';

export interface HardenedRuntimeOptions {
  readonly runtime: NsdeployRuntime;
  /** Interactive consent prompt; required for any grant to be possible. */
  readonly onAskConsent: (info: ConsentRequestInfo) => Promise<ConsentUiDecision>;
  /** Additional infrastructure origins (e.g. a test router override). */
  readonly extraServiceOrigins?: readonly string[];
  readonly sessionTtlMs?: number;
  readonly maxResponseBytes?: number;
}

export interface HardenedRuntime {
  readonly policy: OriginTrustPolicy;
  readonly ledger: ConsentLedger;
  readonly guard: FetchGuard;
  /** Uninstall the guard and fail the consent hook closed. */
  readonly dispose: () => void;
}

interface TraceEventLike {
  readonly kind?: unknown;
  readonly phase?: unknown;
  readonly peerOrigin?: unknown;
  readonly brand?: unknown;
  readonly network?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Extract the published deny list and router origins from the loaded manifest. */
export function extractManifestPolicyInputs(manifest: unknown): {
  readonly deniedOrigins: readonly string[];
  readonly serviceOrigins: readonly string[];
  readonly manifestValid: boolean;
} {
  const result = validateAgentManifest(manifest);
  if (!result.ok) {
    return { deniedOrigins: [], serviceOrigins: [], manifestValid: false };
  }
  const serviceOrigins = new Set<string>();
  const router = result.value.llm_router;
  if (router?.base_url !== undefined) {
    const normalized = normalizeOrigin(router.base_url);
    if (normalized !== '') serviceOrigins.add(normalized);
  }
  if (router?.byok_router !== undefined) {
    const normalized = normalizeOrigin(router.byok_router);
    if (normalized !== '') serviceOrigins.add(normalized);
  }
  return {
    deniedOrigins: result.value.peer_policy?.deny_origins ?? [],
    serviceOrigins: [...serviceOrigins],
    manifestValid: true,
  };
}

function traceEventDetail(event: unknown): TraceEventLike | undefined {
  if (!isRecord(event) || !isRecord(event['detail'])) return undefined;
  return event['detail'] as TraceEventLike;
}

/**
 * Upstream consent info carries `peerOrigin` as a bare host (no scheme). The
 * trust policy and consent ledger key on full origins, so translate: explicit
 * origins pass through, hosts are resolved against the origins the engine
 * already validated for this link. Unknown hosts stay host-keyed (which the
 * fetch guard will refuse — fail closed).
 */
export function resolveRuntimePeerOrigin(rawOrigin: string, runtime: NsdeployRuntime): string {
  const trimmed = rawOrigin.trim();
  if (trimmed === '') return trimmed;
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) return normalizeOrigin(trimmed);
  const allowed = runtime.engine.runtimeAllowedPeers;
  if (allowed !== undefined) {
    for (const candidate of allowed) {
      try {
        if (new URL(candidate).host === trimmed) return candidate;
      } catch {
        /* skip malformed candidates */
      }
    }
  }
  return trimmed;
}

export function hardenRuntime(options: HardenedRuntimeOptions): HardenedRuntime {
  const { runtime } = options;
  const appOrigin = window.location.origin;

  const manifest = runtime.engine.top?.manifest;
  const manifestInputs = extractManifestPolicyInputs(manifest);
  if (!manifestInputs.manifestValid) {
    recordAudit({
      kind: 'violation',
      allowed: false,
      summary:
        'The loaded agent manifest failed strict validation; peer deny-list could not be read.',
    });
  }

  const serviceOrigins = new Set<string>([
    ...manifestInputs.serviceOrigins,
    ...(options.extraServiceOrigins ?? []),
  ]);
  // The effective router the engine selected (user override wins upstream).
  const userRouter = runtime.engine.userRouter?.baseUrl;
  if (typeof userRouter === 'string' && userRouter !== '') {
    const normalized = normalizeOrigin(userRouter);
    if (normalized !== '') serviceOrigins.add(normalized);
  }

  const policy = new OriginTrustPolicy({
    appOrigin,
    serviceOrigins: [...serviceOrigins],
    deniedOrigins: manifestInputs.deniedOrigins,
  });

  const guard = installFetchGuard({
    policy,
    ...(options.maxResponseBytes !== undefined
      ? { maxResponseBytes: options.maxResponseBytes }
      : {}),
  });

  const storedLinkScan = sanitizeStoredPeerLinks(policy);
  recordAudit({
    kind: 'stored-link-removed',
    allowed: true,
    summary:
      storedLinkScan.removed.length === 0
        ? 'Stored peer links scanned; all entries passed the origin trust policy.'
        : `Stored peer links scanned; ${storedLinkScan.removed.length} removed.`,
  });

  const ledger = new ConsentLedger({
    onAsk: options.onAskConsent,
    ...(options.sessionTtlMs !== undefined ? { sessionTtlMs: options.sessionTtlMs } : {}),
  });
  runtime.engine.onConsent = async (info) => {
    // Upstream reports the peer as a bare host; normalize to a full origin so
    // the ledger, the policy and the audit log all use the same identity.
    const peerOrigin = resolveRuntimePeerOrigin(info.peerOrigin, runtime);
    const normalizedInfo = { ...info, peerOrigin };
    const decision = await ledger.decide(normalizedInfo);
    if (decision === 'allow') {
      // The consented origin becomes fetchable for the lifetime of the active
      // grant only; revoking the grant re-blocks it at the fetch boundary.
      policy.grantPeer(peerOrigin);
    } else {
      policy.revokePeer(peerOrigin);
    }
    return decision;
  };

  const onTraceEvent = (event: Event): void => {
    const detail = traceEventDetail(event);
    if (detail === undefined) return;
    if (detail.kind !== 'remote_fetch' || detail.phase !== 'end') return;
    // Upstream trace events record peerOrigin as a bare host (no scheme);
    // resolve it to the consented origin that was actually granted so the
    // identity binding (and its revocations) use the ledger's keys.
    const host = typeof detail.peerOrigin === 'string' ? detail.peerOrigin : '';
    if (host === '') return;
    const peerOrigin = policy.consentedPeerList().find((candidate) => {
      try {
        return new URL(candidate).host === host;
      } catch {
        return false;
      }
    });
    if (peerOrigin === undefined) return;
    ledger.bindPeerIdentity(peerOrigin, {
      ...(typeof detail.brand === 'string' && detail.brand !== '' ? { brand: detail.brand } : {}),
      ...(typeof detail.network === 'string' && detail.network !== ''
        ? { network: detail.network }
        : {}),
    });
  };
  runtime.trace.addEventListener('event', onTraceEvent);

  return {
    policy,
    ledger,
    guard,
    dispose: () => {
      guard.uninstall();
      runtime.trace.removeEventListener('event', onTraceEvent);
      // Fail closed: after teardown no consent can be granted.
      runtime.engine.onConsent = async () => 'decline';
    },
  };
}
