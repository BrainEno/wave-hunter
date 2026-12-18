/**
 * Peer artifact retrieval + provenance stamping (R4 fix).
 *
 * The deterministic eligibility engine only ever runs on validated data — that
 * boundary is upstream of this module (`validatePeerGuidelinesArtifact`,
 * `evaluatePeerGuidelines`). What was missing is an honest trust label and
 * hardening of the fetch itself:
 *
 * - the artifact is fetched only from the consented peer origin (the fetch
 *   guard already enforces redirect/credential policy; this module re-checks
 *   the resolved origin, the content type, the size and the timeout);
 * - the artifact body is hashed (SHA-256 via WebCrypto) so the displayed
 *   decision is bound to the exact bytes received;
 * - the eligibility report is wrapped in a provenance stamp marking every
 *   source URL inside it as **peer-attested**, never locally verified.
 *
 * Unvalidated model-generated text never becomes trusted structured data here:
 * anything that fails validation is returned as an error result, never
 * silently repaired.
 */

import type { ValidationError } from '../../domain/validation';
import type { EligibilityReport } from '../../eligibility/engine';
import { FetchBlockedError } from './fetchGuard';
import { recordAudit } from './audit';

export interface PeerProvenance {
  readonly peerOrigin: string;
  readonly artifactUrl: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly fetchedAt: string;
  readonly attestation: 'peer-attested';
}

export interface FetchedPeerArtifact<T> {
  readonly value: T;
  readonly provenance: PeerProvenance;
}

export type PeerArtifactFetchResult<T> =
  | { readonly ok: true; readonly artifact: FetchedPeerArtifact<T> }
  | { readonly ok: false; readonly errors: readonly ValidationError[] };

export interface FetchPeerArtifactOptions {
  readonly expectedOrigin: string;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
}

const DEFAULT_MAX_BYTES = 1_000_000;
const DEFAULT_TIMEOUT_MS = 10_000;

function toFailure(
  error: unknown,
  path: string,
): { readonly ok: false; readonly errors: readonly ValidationError[] } {
  const message =
    error instanceof FetchBlockedError || error instanceof Error ? error.message : String(error);
  return {
    ok: false,
    errors: [{ path, message }],
  };
}

/**
 * Fetch a JSON artifact from the consented peer origin with explicit origin
 * pinning, content-type and size checks. The fetch itself runs through the
 * installed fetch guard, so redirect/credential policy is enforced below this
 * call as well.
 */
export async function fetchPeerArtifactJson(
  artifactUrl: string | URL,
  options: FetchPeerArtifactOptions,
): Promise<PeerArtifactFetchResult<unknown>> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const startedAt = Date.now();
  let response: Response;
  try {
    response = await fetch(artifactUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return toFailure(error, 'peer.artifact.fetch');
  }
  const finalUrl = response.url === '' ? String(artifactUrl) : response.url;
  let finalOrigin = '';
  try {
    finalOrigin = new URL(finalUrl).origin;
  } catch {
    return {
      ok: false,
      errors: [{ path: 'peer.artifact.url', message: `Unparseable artifact URL "${finalUrl}".` }],
    };
  }
  if (finalOrigin !== options.expectedOrigin) {
    recordAudit({
      kind: 'violation',
      allowed: false,
      summary: `Peer artifact for ${options.expectedOrigin} resolved to ${finalOrigin}; discarded.`,
      detail: { url: finalUrl },
    });
    return {
      ok: false,
      errors: [
        {
          path: 'peer.artifact.origin',
          message: `Peer artifact resolved to a different origin (${finalOrigin}); refusing to use it.`,
        },
      ],
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      errors: [
        {
          path: 'peer.artifact.status',
          message: `Peer artifact fetch failed with HTTP ${response.status}.`,
        },
      ],
    };
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType !== '' && !/application\/(json|.*\+json)/i.test(contentType)) {
    return {
      ok: false,
      errors: [
        {
          path: 'peer.artifact.content-type',
          message: `Peer artifact returned Content-Type "${contentType}"; expected JSON.`,
        },
      ],
    };
  }
  const text = await response.text();
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > maxBytes) {
    return {
      ok: false,
      errors: [
        {
          path: 'peer.artifact.size',
          message: `Peer artifact of ${bytes} bytes exceeds the ${maxBytes}-byte cap.`,
        },
      ],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return {
      ok: false,
      errors: [{ path: 'peer.artifact.json', message: 'Peer artifact is not valid JSON.' }],
    };
  }
  const sha256 = await sha256Hex(text);
  recordAudit({
    kind: 'fetch',
    allowed: true,
    summary: `Peer artifact fetched from ${finalOrigin} (${bytes} bytes, sha256 ${sha256.slice(0, 12)}…).`,
    detail: { url: finalUrl },
  });
  return {
    ok: true,
    artifact: {
      value: parsed,
      provenance: {
        peerOrigin: finalOrigin,
        artifactUrl: finalUrl,
        sha256,
        bytes,
        fetchedAt: new Date(startedAt).toISOString(),
        attestation: 'peer-attested',
      },
    },
  };
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** An eligibility report stamped with the peer provenance it was computed from. */
export interface AttestedEligibilityReport {
  readonly report: EligibilityReport;
  readonly provenance: PeerProvenance;
  /** Every source URL in the report is asserted by the peer, not verified here. */
  readonly evidenceTrust: 'peer-attested';
}

export function stampEligibilityReport(
  report: EligibilityReport,
  provenance: PeerProvenance,
): AttestedEligibilityReport {
  return { report, provenance, evidenceTrust: 'peer-attested' };
}

/** Human-readable attestation line rendered with the decision. */
export function formatAttestation(attested: AttestedEligibilityReport): string {
  return (
    `Peer-attested result — not independently verified by WaveHunter. ` +
    `Peer origin ${attested.provenance.peerOrigin}; artifact ${attested.provenance.artifactUrl}; ` +
    `sha256 ${attested.provenance.sha256.slice(0, 16)}…; fetched ${attested.provenance.fetchedAt}. ` +
    `All evidence URLs inside this report were asserted by the peer.`
  );
}
