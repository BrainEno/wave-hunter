/**
 * Peer link policy (R3 fix).
 *
 * The upstream runtime persists resolved peer links in `localStorage`
 * (`nsdeploy-link-v1::<base>::<network>::<reference>` → target URL) and, when
 * resolving a stored or pre-set link, skips manifest validation and adds the
 * origin to `runtimeAllowedPeers` before any user interaction. A stale or
 * tampered stored entry therefore silently re-arms an origin on every future
 * visit.
 *
 * WaveHunter's integration layer owns the boundary:
 * - `sanitizeStoredPeerLinks` runs at boot: every stored link target must pass
 *   the Origin Trust Policy; entries that fail are removed and reported.
 * - `setValidatedPeerLink` replaces raw `network.setLink` calls: the target is
 *   pinned to the exact network name and must pass the policy before the link
 *   is set.
 *
 * The upstream fetch-path policy remains in place; this module only removes the
 * unvalidated persistent-trust shortcut. Defense in depth: even a re-armed
 * origin cannot fetch without an active consent grant while the fetch guard is
 * installed.
 */

import { parsePeerNetworkUrl, type OriginTrustPolicy, type PeerTarget } from './originTrust';
import { recordAudit } from './audit';

/** localStorage key prefix used by the upstream runtime for resolved links. */
export const NSDEPLOY_LINK_KEY_PREFIX = 'nsdeploy-link-v1::';

export interface StoredLinkRecord {
  readonly key: string;
  readonly reference: string;
  readonly target: string;
}

interface LinkStorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function listStoredLinks(storage: LinkStorageLike): StoredLinkRecord[] {
  const records: StoredLinkRecord[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key === null || !key.startsWith(NSDEPLOY_LINK_KEY_PREFIX)) continue;
    const value = storage.getItem(key);
    if (value === null) continue;
    const reference = key.slice(NSDEPLOY_LINK_KEY_PREFIX.length);
    records.push({ key, reference, target: value });
  }
  return records;
}

export interface StoredLinkScan {
  readonly kept: readonly StoredLinkRecord[];
  readonly removed: readonly StoredLinkRecord[];
}

/**
 * Scan stored nsdeploy link entries and remove the ones whose target fails the
 * Origin Trust Policy (non-http(s), non-HTTPS outside loopback, denied
 * origins). Returns what was kept and what was removed; every removal is
 * audited. Runs before any runtime turn so no stale trust can be re-armed.
 */
export function sanitizeStoredPeerLinks(
  policy: OriginTrustPolicy,
  storage: LinkStorageLike = globalThis.localStorage,
): StoredLinkScan {
  const kept: StoredLinkRecord[] = [];
  const removed: StoredLinkRecord[] = [];
  for (const record of listStoredLinks(storage)) {
    const errors: { path: string; message: string }[] = [];
    // During the scan the expected network name is unknown, so the structural
    // rules (scheme, userinfo, query, fragment, host) are enforced against the
    // URL's own last segment; the exact name pin is applied when a link is
    // actually set or resolved through validatePeerLinkTarget.
    let scannedNetwork = '';
    try {
      scannedNetwork =
        new URL(record.target).pathname
          .split('/')
          .filter((s) => s !== '')
          .at(-1) ?? '';
    } catch {
      scannedNetwork = '';
    }
    const parsed = parsePeerNetworkUrl(record.target, scannedNetwork, errors);
    if (parsed === undefined || policy.isDenied(parsed.origin)) {
      storage.removeItem(record.key);
      removed.push(record);
      recordAudit({
        kind: 'stored-link-removed',
        allowed: false,
        summary: `Removed stored peer link "${record.reference}" → ${record.target} (failed the origin trust policy).`,
        detail: {
          key: record.key,
          reason: errors.map((error) => error.message).join('; ') || 'deny-listed origin',
        },
      });
      continue;
    }
    kept.push(record);
  }
  return { kept, removed };
}

export interface ValidatedPeerLink {
  readonly target: PeerTarget;
}

/**
 * Validate a programmatic peer link target before it touches the runtime
 * network. Fails closed with explicit errors instead of a raw setLink.
 *
 * This checks structure and the published deny list. Fetchability of the peer
 * origin is a separate, consent-gated decision enforced at the fetch boundary;
 * setting a link never grants it.
 */
export function validatePeerLinkTarget(
  rawUrl: string,
  expectedNetwork: string,
  policy: OriginTrustPolicy,
): ValidatedPeerLink {
  const errors: { path: string; message: string }[] = [];
  const parsed = parsePeerNetworkUrl(rawUrl, expectedNetwork, errors);
  if (parsed === undefined) {
    throw new Error(
      `Peer link rejected: ${errors.map((error) => `${error.path}: ${error.message}`).join('; ')}`,
    );
  }
  if (policy.isDenied(parsed.origin)) {
    throw new Error(
      `Peer link rejected: origin ${parsed.origin} is deny-listed by the published peer policy.`,
    );
  }
  return { target: parsed };
}

/**
 * Set a validated peer link on the runtime network and record the audit trail.
 * Returns the pinned target.
 */
export function setValidatedPeerLink(
  network: { readonly setLink: (reference: string, target: string) => void },
  reference: string,
  rawUrl: string,
  policy: OriginTrustPolicy,
): PeerTarget {
  const { target } = validatePeerLinkTarget(rawUrl, reference, policy);
  network.setLink(reference, target.href);
  recordAudit({
    kind: 'consent',
    allowed: true,
    summary: `Peer link "${reference}" pinned to ${target.origin} (network ${target.networkName}).`,
    detail: { url: target.href },
  });
  return target;
}
