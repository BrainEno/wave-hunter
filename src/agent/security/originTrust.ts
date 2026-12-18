/**
 * The single, auditable Origin Trust Policy for WaveHunter's agent integration.
 *
 * Everything that talks to a non-app origin — peer networks, peer artifacts,
 * the LLM router — goes through decisions made here, so there is exactly one
 * place that defines which origins are reachable and why. The policy is
 * deliberately small and deny-by-default:
 *
 * - The page's own origin is always trusted (it is application state).
 * - Service origins (the LLM router) are trusted because the host page or the
 *   published manifest explicitly configured them — never because a peer said
 *   so.
 * - Peer origins are trusted only while an explicit, revocable consent grant
 *   (see consentLedger.ts) is active. The policy itself never grants peers.
 * - HTTPS is mandatory, except loopback hosts (localhost / 127.0.0.1 / ::1)
 *   where plain http is required for reproducible cross-origin browser tests.
 *   This mirrors the upstream runtime's own loopback normalization.
 *
 * Peer URLs are additionally pinned: absolute http(s), no userinfo, no query or
 * fragment, and the last path segment must be the exact network name that the
 * caller intends to run. This closes the URL-parsing edge cases (backslashes,
 * `//`, `..`, scheme-relative strings) that plain string checks miss.
 */

import type { ValidationError } from '../../domain/validation';

/** Hostnames for which plain http is accepted (reproducible local tests only). */
const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '::1'];

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return LOOPBACK_HOSTS.includes(normalized);
}

export function isSecureEnoughOrigin(url: URL): boolean {
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && isLoopbackHost(url.hostname);
}

export interface PeerTarget {
  /** Normalized origin (`scheme://host:port`). */
  readonly origin: string;
  /** Host with optional port (`host:port`), as upstream trace events record it. */
  readonly host: string;
  /** Fully resolved, validated URL of the network (no query/fragment). */
  readonly href: string;
  /** The exact last path segment — the network name to run. */
  readonly networkName: string;
}

/**
 * Parse and validate a peer network URL.
 *
 * `expectedNetwork` is the link-slot reference the caller intends to resolve;
 * the URL's last path segment must equal it exactly. Returns the parsed target
 * or `undefined` when the input fails any rule, with machine-readable errors
 * collected for display.
 */
export function parsePeerNetworkUrl(
  raw: string,
  expectedNetwork: string,
  errors: ValidationError[] = [],
): PeerTarget | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') {
    errors.push({ path: 'peer.url', message: 'Enter the HTTPS URL of a peer network.' });
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    errors.push({ path: 'peer.url', message: 'The value is not a valid absolute URL.' });
    return undefined;
  }
  if (!isSecureEnoughOrigin(url)) {
    errors.push({
      path: 'peer.url.protocol',
      message: 'Peer networks must use HTTPS (plain http is only allowed for loopback test hosts).',
    });
    return undefined;
  }
  if (url.username !== '' || url.password !== '') {
    errors.push({
      path: 'peer.url.userinfo',
      message: 'Peer URLs must not embed credentials (user:password).',
    });
    return undefined;
  }
  if (url.search !== '' || url.hash !== '') {
    errors.push({
      path: 'peer.url.fragments',
      message: 'Peer URLs must not contain a query string or fragment.',
    });
    return undefined;
  }
  if (url.hostname === '') {
    errors.push({ path: 'peer.url.host', message: 'Peer URLs must contain a host.' });
    return undefined;
  }
  if (expectedNetwork.trim() === '') {
    errors.push({ path: 'peer.network', message: 'A network name is required.' });
    return undefined;
  }
  const segments = url.pathname.split('/').filter((segment) => segment !== '');
  const lastSegment = segments.at(-1);
  if (lastSegment === undefined || lastSegment !== expectedNetwork.trim()) {
    errors.push({
      path: 'peer.url.path',
      message: `The URL path must end with "/${expectedNetwork}" so exactly that network is run.`,
    });
    return undefined;
  }
  return { origin: url.origin, host: url.host, href: url.href, networkName: lastSegment };
}

/** One classification decision. `allowed === false` always carries a reason. */
export interface TrustDecision {
  readonly allowed: boolean;
  readonly reason?: string;
}

export type OriginClass =
  'same-origin' | 'service' | 'peer-consented' | 'peer-unconsented' | 'denied' | 'forbidden';

export interface OriginTrustPolicyOptions {
  /** The page origin (application state — always trusted). */
  readonly appOrigin: string;
  /** Origins the host page/manifest configured as infrastructure (LLM router). */
  readonly serviceOrigins?: readonly string[];
  /** Origins the published manifest denies (`peer_policy.deny_origins`). */
  readonly deniedOrigins?: readonly string[];
}

/**
 * Mutable, inspectable trust policy. Peer access changes only through
 * `grantPeer`/`revokePeer` calls made by the consent layer — never through
 * remote data.
 */
export class OriginTrustPolicy {
  private readonly appOrigin: string;
  private readonly serviceOrigins = new Set<string>();
  private readonly deniedOrigins = new Set<string>();
  private readonly consentedPeers = new Set<string>();

  constructor(options: OriginTrustPolicyOptions) {
    this.appOrigin = normalizeOrigin(options.appOrigin);
    for (const origin of options.serviceOrigins ?? []) {
      const normalized = normalizeOrigin(origin);
      if (normalized !== '') this.serviceOrigins.add(normalized);
    }
    for (const origin of options.deniedOrigins ?? []) {
      const normalized = normalizeOrigin(origin);
      if (normalized !== '') this.deniedOrigins.add(normalized);
    }
  }

  get pageOrigin(): string {
    return this.appOrigin;
  }

  /** Infrastructure origins currently trusted (for audit display). */
  serviceOriginList(): readonly string[] {
    return [...this.serviceOrigins].sort();
  }

  /** Register one additional service origin (e.g. a user-configured router). */
  allowServiceOrigin(origin: string): void {
    const normalized = normalizeOrigin(origin);
    if (normalized !== '' && normalized !== this.appOrigin) this.serviceOrigins.add(normalized);
  }

  /** Mark a peer origin as consented. Returns false for denied/invalid origins. */
  grantPeer(origin: string): boolean {
    const normalized = normalizeOrigin(origin);
    if (normalized === '' || this.deniedOrigins.has(normalized)) return false;
    this.consentedPeers.add(normalized);
    return true;
  }

  revokePeer(origin: string): boolean {
    return this.consentedPeers.delete(normalizeOrigin(origin));
  }

  revokeAllPeers(): number {
    const count = this.consentedPeers.size;
    this.consentedPeers.clear();
    return count;
  }

  consentedPeerList(): readonly string[] {
    return [...this.consentedPeers].sort();
  }

  isServiceOrigin(origin: string): boolean {
    return this.serviceOrigins.has(normalizeOrigin(origin));
  }

  isDenied(origin: string): boolean {
    return this.deniedOrigins.has(normalizeOrigin(origin));
  }

  isPeerConsented(origin: string): boolean {
    return this.consentedPeers.has(normalizeOrigin(origin));
  }

  /** Classify a URL against the policy without deciding fetchability. */
  classify(url: URL): OriginClass {
    const origin = url.origin;
    if (origin === this.appOrigin) return 'same-origin';
    if (!isSecureEnoughOrigin(url)) return 'forbidden';
    if (this.deniedOrigins.has(origin)) return 'denied';
    if (this.serviceOrigins.has(origin)) return 'service';
    if (this.consentedPeers.has(origin)) return 'peer-consented';
    return 'peer-unconsented';
  }

  /** Decide whether a fetch to this URL may proceed at all. */
  canFetch(url: URL): TrustDecision {
    const classification = this.classify(url);
    switch (classification) {
      case 'same-origin':
        return { allowed: true };
      case 'service':
        return { allowed: true };
      case 'peer-consented':
        return { allowed: true };
      case 'denied':
        return {
          allowed: false,
          reason: `Origin ${url.origin} is deny-listed by the published peer policy.`,
        };
      case 'peer-unconsented':
        return {
          allowed: false,
          reason: `Origin ${url.origin} has no active consent grant.`,
        };
      case 'forbidden':
        return {
          allowed: false,
          reason: `Origin ${url.origin} is not allowed by the origin trust policy (HTTPS required outside loopback).`,
        };
      default: {
        const exhaustive: never = classification;
        return { allowed: false, reason: `Unknown classification: ${String(exhaustive)}` };
      }
    }
  }
}

/** Normalize an origin string; returns '' for unparseable input. */
export function normalizeOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return '';
  }
}

/**
 * Parse any fetch input (string | URL | Request) into an absolute URL plus the
 * effective credential/redirect modes. Returns undefined when the URL cannot
 * be resolved. This is the guarded-fetch front door used by fetchGuard.ts.
 */
export function resolveFetchInput(
  input: string | URL | Request,
  baseHref?: string,
):
  | {
      readonly url: URL;
      readonly credentials: RequestCredentials;
      readonly redirect: RequestRedirect;
    }
  | undefined {
  try {
    if (typeof input === 'string') {
      const url = new URL(input, baseHref);
      return { url, credentials: 'same-origin', redirect: 'follow' };
    }
    if (input instanceof URL) {
      return { url: new URL(input.href), credentials: 'same-origin', redirect: 'follow' };
    }
    const url = new URL(input.url);
    return { url, credentials: input.credentials, redirect: input.redirect };
  } catch {
    return undefined;
  }
}
