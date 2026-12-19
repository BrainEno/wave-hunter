import { describe, expect, it } from 'vitest';
import { ConsentLedger, normalizeConsentKind, type ConsentRequestInfo } from './consentLedger';
import { auditSnapshot, resetAudit } from './audit';

function fixedClock(startMs = 1_700_000_000_000): () => number {
  let current = startMs;
  return () => {
    current += 1;
    return current;
  };
}

function askingLedger(decision: 'allow-once' | 'allow-session' | 'decline' = 'allow-once'): {
  readonly ledger: ConsentLedger;
  readonly askCount: () => number;
} {
  let count = 0;
  const ledger = new ConsentLedger({
    now: fixedClock(),
    onAsk: async () => {
      count += 1;
      return decision;
    },
  });
  return { ledger, askCount: () => count };
}

describe('ConsentLedger', () => {
  it('declines by default when no UI is attached (headless fail-closed)', async () => {
    resetAudit();
    const ledger = new ConsentLedger({ now: fixedClock() });
    const decision = await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' });
    expect(decision).toBe('decline');
    expect(ledger.listActive()).toHaveLength(0);
  });

  it('asks the UI when no grant exists and records the decision', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-once');
    const decision = await ledger.decide({
      peerOrigin: 'https://peer.example',
      kind: 'network',
      requestText: 'Call the fictional publisher',
    });
    expect(decision).toBe('allow');
    expect(askCount()).toBe(1);
    const grants = auditSnapshot().filter((entry) => entry.kind === 'grant');
    expect(grants.some((entry) => entry.summary.includes('once'))).toBe(true);
  });

  it('re-prompts for every request after an allow-once answer (no silent replay)', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-once');
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount()).toBe(2);
  });

  it('applies session grants silently within the TTL and re-prompts after expiry', async () => {
    let current = 1_700_000_000_000;
    const now = (): number => current;
    let askCount = 0;
    const ledger = new ConsentLedger({
      now,
      sessionTtlMs: 1_000,
      onAsk: async () => {
        askCount += 1;
        return 'allow-session';
      },
    });
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount).toBe(1);
    current += 999;
    // Still inside the TTL: no new prompt.
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount).toBe(1);
    current += 1_001;
    // Expired: the request must not be silently authorized — a fresh prompt happens.
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount).toBe(2);
  });

  it('binds grants to origin AND capability kind (no cross-capability reuse)', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-session');
    await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' });
    // A different capability on the same origin needs its own consent.
    await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'mcp' });
    // A different origin under the same capability needs its own consent.
    await ledger.decide({ peerOrigin: 'https://other.example', kind: 'network' });
    expect(askCount()).toBe(3);
    expect(
      ledger
        .listActive()
        .map((grant) => `${grant.peerOrigin}:${grant.kind}`)
        .sort(),
    ).toEqual([
      'https://other.example:network',
      'https://peer.example:mcp',
      'https://peer.example:network',
    ]);
  });

  it('honors explicit pre-authorization exactly once (single use)', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-once');
    ledger.preAuthorize({
      peerOrigin: 'https://peer.example',
      kind: 'network',
      purpose: 'fixed interoperability request',
      scope: 'once',
    });
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount()).toBe(0);
    // The grant was consumed: the next request needs consent again.
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'allow',
    );
    expect(askCount()).toBe(1);
  });

  it('does not match a malformed origin against a pre-authorization', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-once');
    ledger.preAuthorize({ peerOrigin: 'https://peer.example', kind: 'network', scope: 'once' });
    expect(await ledger.decide({ peerOrigin: 'https: //peer.example', kind: 'network' })).toBe(
      'allow',
    ); // prompting ledger still answers allow-once
    expect(askCount()).toBe(1);
  });

  it('revokes by origin and revokes everything', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-session');
    await ledger.decide({ peerOrigin: 'https://a.example', kind: 'network' });
    await ledger.decide({ peerOrigin: 'https://b.example', kind: 'network' });
    expect(ledger.revokeOrigin('https://a.example')).toBe(1);
    expect(ledger.listActive().map((grant) => grant.peerOrigin)).toEqual(['https://b.example']);
    expect(ledger.revokeAll()).toBe(1);
    expect(ledger.listActive()).toHaveLength(0);
    expect(askCount()).toBe(2);
    // After revocation the next call must re-prompt.
    await ledger.decide({ peerOrigin: 'https://a.example', kind: 'network' });
    expect(askCount()).toBe(3);
  });

  it('invalidates grants when the peer identity changes (manifest swap attack)', async () => {
    resetAudit();
    const { ledger, askCount } = askingLedger('allow-session');
    await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' });
    ledger.bindPeerIdentity('https://peer.example', {
      brand: 'Fixture A',
      network: 'fictional_publisher',
    });
    expect(ledger.listActive()).toHaveLength(1);
    const changed = ledger.bindPeerIdentity('https://peer.example', {
      brand: 'Something Else',
      network: 'fictional_publisher',
    });
    expect(changed.changed).toBe(true);
    expect(ledger.listActive()).toHaveLength(0);
    // The next call re-prompts instead of silently reusing the stale grant.
    await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' });
    expect(askCount()).toBe(2);
    const identityAudits = auditSnapshot().filter((entry) => entry.kind === 'identity-change');
    expect(identityAudits).toHaveLength(1);
  });

  it('does not treat missing identity fields as changes', () => {
    const ledger = new ConsentLedger({ now: fixedClock() });
    ledger.bindPeerIdentity('https://peer.example', { brand: 'B', network: 'N' });
    expect(
      ledger.bindPeerIdentity('https://peer.example', { brand: 'B', network: 'N', frontMan: 'F' })
        .changed,
    ).toBe(false);
  });

  it('declines when the UI throws (prompt failure is not consent)', async () => {
    const ledger = new ConsentLedger({
      now: fixedClock(),
      onAsk: async () => {
        throw new Error('UI crashed');
      },
    });
    expect(await ledger.decide({ peerOrigin: 'https://peer.example', kind: 'network' })).toBe(
      'decline',
    );
  });

  it('normalizes unknown kinds to the network kind', () => {
    expect(normalizeConsentKind('network')).toBe('network');
    expect(normalizeConsentKind('mcp')).toBe('mcp');
    expect(normalizeConsentKind('link')).toBe('link');
    expect(normalizeConsentKind('weird')).toBe('network');
    expect(normalizeConsentKind(undefined)).toBe('network');
  });

  it('re-prompts and revokes when a session grant expires (expired consent never authorizes)', async () => {
    resetAudit();
    let current = 1_700_000_000_000;
    let count = 0;
    const ledger = new ConsentLedger({
      now: () => current,
      sessionTtlMs: 1_000,
      onAsk: async () => {
        count += 1;
        return 'allow-session';
      },
    });
    const request = { peerOrigin: 'https://peer.example', kind: 'network' as const };
    expect(await ledger.decide(request)).toBe('allow');
    expect(count).toBe(1);
    // Immediately afterwards the fresh session grant authorizes without asking.
    expect(await ledger.decide(request)).toBe('allow');
    expect(count).toBe(1);
    // After the TTL elapses the grant is dead: the ledger revokes it, audits
    // the expiry, and asks the user again instead of authorizing.
    current += 5_000;
    expect(await ledger.decide(request)).toBe('allow');
    expect(count).toBe(2);
    const revoked = auditSnapshot().filter((entry) => entry.kind === 'revoke');
    expect(revoked.some((entry) => entry.summary.includes('expired'))).toBe(true);
  });

  it('handles concurrent requests honestly: each concurrent request gets its own prompt, no grant is shared or replayed', async () => {
    resetAudit();
    // A UI that answers every prompt with allow-once after a tick, so both
    // concurrent decide() calls are pending at the same time.
    const asks: ConsentRequestInfo[] = [];
    const ledger = new ConsentLedger({
      now: fixedClock(),
      onAsk: async (info) => {
        asks.push(info);
        await new Promise((resolve) => setTimeout(resolve, 0));
        return 'allow-once';
      },
    });
    const request = { peerOrigin: 'https://peer.example', kind: 'network' as const };
    const [first, second] = await Promise.all([ledger.decide(request), ledger.decide(request)]);
    expect(first).toBe('allow');
    expect(second).toBe('allow');
    // Both concurrent requests were prompted individually (never collapsed or
    // answered from a shared grant)...
    expect(asks).toHaveLength(2);
    // ...and allow-once leaves nothing behind for a later request.
    expect(ledger.listActive()).toHaveLength(0);
  });
});
