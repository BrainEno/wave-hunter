/**
 * Explicit, auditable consent ledger for peer communication (R2 fix).
 *
 * Installed as the vendored runtime engine's `onConsent` hook, replacing the
 * upstream defaults which are unacceptable for this site:
 *
 * - upstream returns `"allow"` when no UI hook is attached (headless
 *   default-allow) — this ledger **defaults to decline**;
 * - upstream remembers `"always"` per origin for the engine's lifetime with no
 *   revocation — this ledger issues grants that are either consumed once
 *   (`scope: "once"`) or expire after a session TTL, and can always be
 *   revoked;
 * - upstream consent is keyed by origin only — this ledger binds each grant to
 *   the peer origin **and** the capability kind (`network` invoke, `mcp` tool
 *   call, `link` resolution) and records the purpose text that was shown;
 * - when a peer's published identity (brand / network name / front agent)
 *   changes between calls, all grants for that origin are invalidated — a
 *   grant must never survive a change of the thing it was granted to.
 *
 * Grants are in-memory for the page session on purpose: persisting them would
 * reintroduce permanent, broad permissions across visits. The upstream engine
 * never sees `"always"`, so its internal always-map stays empty.
 */

import { recordAudit } from './audit';

/** Capability kinds the upstream runtime asks consent for. */
export type ConsentKind = 'network' | 'mcp' | 'link';

export interface ConsentRequestInfo {
  readonly peerOrigin: string;
  readonly peerLabel?: string;
  readonly kind?: string;
  readonly requestText?: string;
}

export type ConsentScope = 'once' | 'session';

/** What the UI is asked to return for every prompt. */
export type ConsentUiDecision = 'allow-once' | 'allow-session' | 'decline';

export interface ConsentGrant {
  readonly id: string;
  readonly peerOrigin: string;
  readonly kind: ConsentKind;
  readonly purpose: string;
  readonly scope: ConsentScope;
  readonly grantedAt: string;
  /** ISO instant after which a session-scope grant is invalid; null for once. */
  readonly expiresAt: string | null;
}

export interface ConsentLedgerOptions {
  /**
   * The interactive prompt. Returning `decline` (or throwing) fails closed.
   * When absent, every request is declined: headless embeddings get no silent
   * access.
   */
  readonly onAsk?: (info: ConsentRequestInfo) => Promise<ConsentUiDecision>;
  /** Session-scope lifetime in milliseconds. Default 15 minutes. */
  readonly sessionTtlMs?: number;
  /** Injectable clock for tests. */
  readonly now?: () => number;
}

const KINDS: readonly ConsentKind[] = ['network', 'mcp', 'link'];

export function normalizeConsentKind(kind: string | undefined): ConsentKind {
  const candidate = (kind ?? '').trim();
  const match = KINDS.find((known) => known === candidate);
  return match ?? 'network';
}

function fingerprint(text: string | undefined): string {
  const trimmed = (text ?? '').trim();
  if (trimmed === '') return '';
  return trimmed.length <= 160 ? trimmed : `${trimmed.slice(0, 157)}…`;
}

export class ConsentLedger {
  private readonly grants = new Map<string, ConsentGrant>();
  private readonly identities = new Map<
    string,
    { readonly brand?: string; readonly network?: string; readonly frontMan?: string }
  >();
  private readonly onAsk: ((info: ConsentRequestInfo) => Promise<ConsentUiDecision>) | undefined;
  private readonly sessionTtlMs: number;
  private readonly now: () => number;
  private counter = 0;

  constructor(options: ConsentLedgerOptions = {}) {
    this.onAsk = options.onAsk;
    this.sessionTtlMs = options.sessionTtlMs ?? 15 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  private newGrant(
    peerOrigin: string,
    kind: ConsentKind,
    purpose: string,
    scope: ConsentScope,
    store: boolean,
  ): ConsentGrant {
    this.counter += 1;
    const grantedAtMs = this.now();
    const grant: ConsentGrant = {
      id: `consent-${grantedAtMs}-${this.counter}`,
      peerOrigin,
      kind,
      purpose,
      scope,
      grantedAt: new Date(grantedAtMs).toISOString(),
      expiresAt:
        scope === 'session' ? new Date(grantedAtMs + this.sessionTtlMs).toISOString() : null,
    };
    if (store) {
      const key = `${peerOrigin}::${kind}`;
      // One active grant per origin+kind: a newer decision supersedes an older
      // one instead of accumulating permissions.
      this.grants.set(key, grant);
    }
    recordAudit({
      kind: 'grant',
      allowed: true,
      summary: store
        ? `Consent granted (${scope}) for ${kind} calls to ${peerOrigin}.`
        : `Consent granted (once, consumed by this request) for ${kind} calls to ${peerOrigin}.`,
      detail: { purpose: fingerprint(purpose), expiresAt: grant.expiresAt ?? 'never (single use)' },
    });
    return grant;
  }

  private isActive(grant: ConsentGrant, atMs: number): boolean {
    if (grant.scope === 'once') return true;
    if (grant.expiresAt === null) return true;
    return Date.parse(grant.expiresAt) > atMs;
  }

  private revokeKey(key: string, reason: string): void {
    const grant = this.grants.get(key);
    if (grant === undefined) return;
    this.grants.delete(key);
    recordAudit({
      kind: 'revoke',
      allowed: false,
      summary: `Consent for ${grant.kind} calls to ${grant.peerOrigin} revoked (${reason}).`,
      detail: { purpose: fingerprint(grant.purpose) },
    });
  }

  /**
   * Decide one consent request. Active grant → allow (once-grants are
   * consumed). Otherwise prompt the UI; no UI means decline, and every outcome
   * is audited. Never returns upstream's `"always"`.
   */
  async decide(info: ConsentRequestInfo): Promise<'allow' | 'decline'> {
    const peerOrigin = info.peerOrigin.trim();
    const kind = normalizeConsentKind(info.kind);
    const atMs = this.now();
    const key = `${peerOrigin}::${kind}`;
    const active = this.grants.get(key);
    if (active !== undefined && this.isActive(active, atMs)) {
      if (active.scope === 'once') {
        this.grants.delete(key);
        recordAudit({
          kind: 'consent',
          allowed: true,
          summary: `Single-use consent consumed for ${kind} call to ${peerOrigin}.`,
        });
      } else {
        recordAudit({
          kind: 'consent',
          allowed: true,
          summary: `Session consent applied for ${kind} call to ${peerOrigin}.`,
        });
      }
      return 'allow';
    }
    if (active !== undefined) this.revokeKey(key, 'expired');

    const purpose = fingerprint(info.requestText) || `runtime ${kind} request`;
    recordAudit({
      kind: 'consent',
      allowed: false,
      summary: `Consent required for ${kind} call to ${peerOrigin}.`,
      detail: { purpose },
    });
    if (this.onAsk === undefined) {
      recordAudit({
        kind: 'consent',
        allowed: false,
        summary: `No consent UI attached; request to ${peerOrigin} declined by default.`,
      });
      return 'decline';
    }
    let decision: ConsentUiDecision;
    try {
      decision = await this.onAsk({ ...info, kind });
    } catch (error) {
      recordAudit({
        kind: 'consent',
        allowed: false,
        summary: `Consent prompt failed; request to ${peerOrigin} declined.`,
        detail: { error: error instanceof Error ? error.message : String(error) },
      });
      return 'decline';
    }
    if (decision === 'decline') {
      recordAudit({
        kind: 'consent',
        allowed: false,
        summary: `User declined the ${kind} call to ${peerOrigin}.`,
      });
      return 'decline';
    }
    // allow-once authorizes exactly the request that triggered the prompt: it
    // is recorded but never stored, so the next request must ask again.
    this.newGrant(
      peerOrigin,
      kind,
      purpose,
      decision === 'allow-session' ? 'session' : 'once',
      decision === 'allow-session',
    );
    return 'allow';
  }

  /**
   * Record an explicit grant without prompting (e.g. a user who already
   * reviewed the destination in the app UI and pressed "Consent and run").
   * Same rules apply as prompted grants: audited, scoped, revocable.
   */
  preAuthorize(request: {
    readonly peerOrigin: string;
    readonly kind?: ConsentKind;
    readonly purpose?: string;
    readonly scope?: ConsentScope;
  }): ConsentGrant {
    const kind = request.kind ?? 'network';
    const scope = request.scope ?? 'once';
    return this.newGrant(
      request.peerOrigin.trim(),
      kind,
      request.purpose ?? 'explicit app-level authorization',
      scope,
      true,
    );
  }

  /**
   * Record the observed published identity of a peer. When the identity
   * differs from the previously observed one for that origin, all grants for
   * the origin are invalidated: a grant must not outlive the thing it was
   * granted to. Fields that are absent are compared only when both sides
   * define them.
   */
  bindPeerIdentity(
    peerOrigin: string,
    identity: { readonly brand?: string; readonly network?: string; readonly frontMan?: string },
  ): { readonly changed: boolean } {
    const previous = this.identities.get(peerOrigin);
    this.identities.set(peerOrigin, identity);
    if (previous === undefined) return { changed: false };
    const changed =
      (identity.brand !== undefined &&
        previous.brand !== undefined &&
        previous.brand !== identity.brand) ||
      (identity.network !== undefined &&
        previous.network !== undefined &&
        previous.network !== identity.network) ||
      (identity.frontMan !== undefined &&
        previous.frontMan !== undefined &&
        previous.frontMan !== identity.frontMan);
    if (changed) {
      for (const key of [...this.grants.keys()]) {
        if (key.startsWith(`${peerOrigin}::`)) this.revokeKey(key, 'peer identity changed');
      }
      recordAudit({
        kind: 'identity-change',
        allowed: false,
        summary: `Peer identity for ${peerOrigin} changed; all grants for it were revoked.`,
        detail: {
          from: `${previous.brand ?? '?'} / ${previous.network ?? '?'} / ${previous.frontMan ?? '?'}`,
          to: `${identity.brand ?? '?'} / ${identity.network ?? '?'} / ${identity.frontMan ?? '?'}`,
        },
      });
    }
    return { changed };
  }

  /** Grants currently held (unexpired). */
  listActive(): readonly ConsentGrant[] {
    const atMs = this.now();
    return [...this.grants.values()].filter((grant) => this.isActive(grant, atMs));
  }

  /** Revoke every grant for one origin. */
  revokeOrigin(peerOrigin: string): number {
    const prefix = `${peerOrigin}::`;
    let count = 0;
    for (const key of [...this.grants.keys()]) {
      if (key.startsWith(prefix)) {
        this.revokeKey(key, 'user revoked');
        count += 1;
      }
    }
    return count;
  }

  /** Revoke everything. */
  revokeAll(): number {
    let count = 0;
    for (const key of [...this.grants.keys()]) {
      this.revokeKey(key, 'user revoked');
      count += 1;
    }
    return count;
  }
}
