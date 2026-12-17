import { describe, expect, it } from 'vitest';
import { OriginTrustPolicy } from './originTrust';
import {
  NSDEPLOY_LINK_KEY_PREFIX,
  sanitizeStoredPeerLinks,
  setValidatedPeerLink,
  validatePeerLinkTarget,
} from './peerLinkPolicy';
import { auditSnapshot, resetAudit } from './audit';

class FakeStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function makePolicy(): OriginTrustPolicy {
  return new OriginTrustPolicy({
    appOrigin: 'https://app.example',
    deniedOrigins: ['https://denied-peer.invalid'],
  });
}

describe('sanitizeStoredPeerLinks', () => {
  it('keeps links that pass the origin trust policy', () => {
    resetAudit();
    const storage = new FakeStorage();
    storage.setItem(
      `${NSDEPLOY_LINK_KEY_PREFIX}https://app.example::wave_hunter::fictional_publisher`,
      'https://peer.example/fictional_publisher',
    );
    const scan = sanitizeStoredPeerLinks(makePolicy(), storage);
    expect(scan.removed).toHaveLength(0);
    expect(scan.kept).toHaveLength(1);
  });

  it('removes insecure-scheme stored links (http on a public host)', () => {
    resetAudit();
    const storage = new FakeStorage();
    storage.setItem(
      `${NSDEPLOY_LINK_KEY_PREFIX}https://app.example::wave_hunter::fictional_publisher`,
      'http://attacker.example/fictional_publisher',
    );
    const scan = sanitizeStoredPeerLinks(makePolicy(), storage);
    expect(scan.removed).toHaveLength(1);
    expect(
      storage.getItem(
        `${NSDEPLOY_LINK_KEY_PREFIX}https://app.example::wave_hunter::fictional_publisher`,
      ),
    ).toBeNull();
    expect(auditSnapshot().some((entry) => entry.kind === 'stored-link-removed')).toBe(true);
  });

  it('removes stored links pointing at deny-listed origins', () => {
    resetAudit();
    const storage = new FakeStorage();
    storage.setItem(
      `${NSDEPLOY_LINK_KEY_PREFIX}https://app.example::wave_hunter::fictional_publisher`,
      'https://denied-peer.invalid/fictional_publisher',
    );
    expect(sanitizeStoredPeerLinks(makePolicy(), storage).removed).toHaveLength(1);
  });

  it('removes stored links with embedded credentials or query strings', () => {
    resetAudit();
    const storage = new FakeStorage();
    storage.setItem(
      `${NSDEPLOY_LINK_KEY_PREFIX}a::n::r1`,
      'https://user:pw@peer.example/fictional_publisher',
    );
    storage.setItem(
      `${NSDEPLOY_LINK_KEY_PREFIX}a::n::r2`,
      'https://peer.example/fictional_publisher?x=1',
    );
    const scan = sanitizeStoredPeerLinks(makePolicy(), storage);
    expect(scan.removed.map((record) => record.reference).sort()).toEqual(['a::n::r1', 'a::n::r2']);
  });

  it('leaves non-link storage keys untouched', () => {
    const storage = new FakeStorage();
    storage.setItem('unrelated-key', 'http://anything.example/whatever');
    const scan = sanitizeStoredPeerLinks(makePolicy(), storage);
    expect(scan.removed).toHaveLength(0);
    expect(storage.getItem('unrelated-key')).toBe('http://anything.example/whatever');
  });
});

describe('validatePeerLinkTarget / setValidatedPeerLink', () => {
  it('validates a pinned target for the exact network name', () => {
    const policy = makePolicy();
    const validated = validatePeerLinkTarget(
      'https://peer.example/fictional_publisher',
      'fictional_publisher',
      policy,
    );
    expect(validated.target.origin).toBe('https://peer.example');
  });

  it('rejects a URL whose network name differs from the link slot', () => {
    const policy = makePolicy();
    expect(() =>
      validatePeerLinkTarget('https://peer.example/other_network', 'fictional_publisher', policy),
    ).toThrow(/must end with/);
  });

  it('rejects deny-listed targets', () => {
    const policy = makePolicy();
    expect(() =>
      validatePeerLinkTarget(
        'https://denied-peer.invalid/fictional_publisher',
        'fictional_publisher',
        policy,
      ),
    ).toThrow(/deny-listed/);
  });

  it('sets the link only after validation and audits the pin', () => {
    resetAudit();
    const policy = makePolicy();
    const setCalls: Array<[string, string]> = [];
    const network = {
      setLink: (reference: string, target: string) => void setCalls.push([reference, target]),
    };
    const target = setValidatedPeerLink(
      network,
      'fictional_publisher',
      'https://peer.example/fictional_publisher',
      policy,
    );
    expect(setCalls).toEqual([['fictional_publisher', 'https://peer.example/fictional_publisher']]);
    expect(target.networkName).toBe('fictional_publisher');
    expect(auditSnapshot().some((entry) => entry.summary.includes('pinned to'))).toBe(true);
  });

  it('never calls setLink for an invalid target', () => {
    const policy = makePolicy();
    const setCalls: Array<[string, string]> = [];
    const network = {
      setLink: (reference: string, target: string) => void setCalls.push([reference, target]),
    };
    expect(() =>
      setValidatedPeerLink(network, 'fictional_publisher', 'javascript:alert(1)', policy),
    ).toThrow();
    expect(setCalls).toHaveLength(0);
  });
});
