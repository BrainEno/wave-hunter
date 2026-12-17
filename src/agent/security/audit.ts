/**
 * In-memory security audit bus for the peer-communication integration layer.
 *
 * Every security-relevant decision (allowed/blocked fetch, consent grant,
 * revocation, identity change, stored-link removal) is recorded here so the UI
 * can show an auditable trail and tests can assert on it. Entries are also
 * dispatched as `wavehunter:security-audit` CustomEvents on `window` so
 * loosely-coupled surfaces (the workbench panel) can subscribe.
 *
 * The buffer is bounded; the oldest entries are dropped first. Nothing here is
 * persisted: the audit trail lives for the page session only.
 */

export type SecurityAuditKind =
  | 'fetch'
  | 'consent'
  | 'grant'
  | 'revoke'
  | 'violation'
  | 'identity-change'
  | 'stored-link-removed';

export interface SecurityAuditEntry {
  readonly at: string;
  readonly kind: SecurityAuditKind;
  readonly allowed: boolean;
  readonly summary: string;
  readonly detail?: Readonly<Record<string, string>>;
}

const MAX_ENTRIES = 200;

const entries: SecurityAuditEntry[] = [];
const listeners = new Set<(entry: SecurityAuditEntry) => void>();
let sequence = 0;

/** Record one audit entry. Safe to call from any module in the app origin. */
export function recordAudit(entry: Omit<SecurityAuditEntry, 'at'>): SecurityAuditEntry {
  sequence += 1;
  const full: SecurityAuditEntry = {
    ...entry,
    ...(entry.detail !== undefined ? { detail: entry.detail } : {}),
    at: new Date().toISOString(),
  };
  entries.push(full);
  if (entries.length > MAX_ENTRIES) entries.shift();
  for (const listener of listeners) {
    try {
      listener(full);
    } catch {
      // A broken listener must never break the security decision itself.
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent<SecurityAuditEntry>('wavehunter:security-audit', { detail: full }),
      );
    } catch {
      // Non-DOM contexts (unit tests) simply skip dispatch.
    }
  }
  return full;
}

/** Subscribe to new entries. Returns an unsubscribe function. */
export function subscribeAudit(listener: (entry: SecurityAuditEntry) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Snapshot of the current buffer (oldest first). */
export function auditSnapshot(): readonly SecurityAuditEntry[] {
  return [...entries];
}

/** Test/teardown helper: clears the buffer and all listeners. */
export function resetAudit(): void {
  entries.length = 0;
  listeners.clear();
  sequence = 0;
}

/** Monotonic marker used by tests to prove ordering of audit entries. */
export function auditSequence(): number {
  return sequence;
}
