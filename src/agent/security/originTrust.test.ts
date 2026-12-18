import { describe, expect, it } from 'vitest';
import { assert as fcAssert, nat, property, string as fcString, stringMatching } from 'fast-check';
import {
  isLoopbackHost,
  isSecureEnoughOrigin,
  normalizeOrigin,
  OriginTrustPolicy,
  parsePeerNetworkUrl,
} from './originTrust';

describe('parsePeerNetworkUrl', () => {
  it('accepts an exact https network URL and pins its parts', () => {
    const parsed = parsePeerNetworkUrl(
      'https://peer.example/fictional_publisher',
      'fictional_publisher',
    );
    expect(parsed).toBeDefined();
    expect(parsed?.origin).toBe('https://peer.example');
    expect(parsed?.href).toBe('https://peer.example/fictional_publisher');
    expect(parsed?.networkName).toBe('fictional_publisher');
  });

  it('accepts nested paths whose last segment is the network name', () => {
    const parsed = parsePeerNetworkUrl(
      'https://peer.example/agents/v2/fictional_publisher',
      'fictional_publisher',
    );
    expect(parsed?.href).toBe('https://peer.example/agents/v2/fictional_publisher');
  });

  it('accepts plain http only for loopback hosts (reproducible cross-origin tests)', () => {
    expect(
      parsePeerNetworkUrl('http://localhost:4611/fictional_publisher', 'fictional_publisher'),
    ).toBeDefined();
    expect(
      parsePeerNetworkUrl('http://127.0.0.1:4611/fictional_publisher', 'fictional_publisher'),
    ).toBeDefined();
    expect(
      parsePeerNetworkUrl('http://peer.example/fictional_publisher', 'fictional_publisher'),
    ).toBeUndefined();
  });

  it.each([
    ['javascript:alert(1)', 'scheme'],
    ['data:text/html,hello', 'scheme'],
    ['file:///etc/passwd', 'scheme'],
    ['https://user:pass@peer.example/fictional_publisher', 'userinfo'],
    ['https://peer.example/fictional_publisher?next=evil', 'query'],
    ['https://peer.example/fictional_publisher#fragment', 'fragment'],
    ['https://peer.example/other_network', 'wrong network'],
    ['', 'empty'],
    ['not a url at all', 'unparseable'],
    ['//peer.example/fictional_publisher', 'scheme-relative'],
  ])('rejects %s (%s)', (raw) => {
    expect(parsePeerNetworkUrl(raw, 'fictional_publisher')).toBeUndefined();
  });

  it('accepts a trailing slash (upstream parses the same network) but pins the origin', () => {
    const parsed = parsePeerNetworkUrl(
      'https://peer.example/fictional_publisher/',
      'fictional_publisher',
    );
    expect(parsed?.origin).toBe('https://peer.example');
  });

  it('rejects URLs whose last segment is a traversal attempt', () => {
    expect(
      parsePeerNetworkUrl('https://peer.example/../../fictional_publisher', 'fictional_publisher'),
    ).toBeDefined(); // URL normalizes the traversal; the last segment is still exact
    expect(parsePeerNetworkUrl('https://peer.example/a/..', 'fictional_publisher')).toBeUndefined();
  });

  it('reports machine-readable errors for display', () => {
    const errors: { path: string; message: string }[] = [];
    parsePeerNetworkUrl('http://peer.example/fictional_publisher', 'fictional_publisher', errors);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.path).toBe('peer.url.protocol');
  });
});

describe('OriginTrustPolicy', () => {
  const policy = new OriginTrustPolicy({
    appOrigin: 'https://app.example',
    serviceOrigins: ['https://router.example/api/'],
    deniedOrigins: ['https://denied-peer.invalid'],
  });

  it('classifies the app origin as same-origin', () => {
    expect(policy.classify(new URL('https://app.example/anything'))).toBe('same-origin');
    expect(policy.canFetch(new URL('https://app.example/agent-manifest.json')).allowed).toBe(true);
  });

  it('allows configured service origins without consent', () => {
    expect(policy.classify(new URL('https://router.example/api/chat/completions'))).toBe('service');
    expect(policy.canFetch(new URL('https://router.example/api/chat/completions')).allowed).toBe(
      true,
    );
  });

  it('denies peers until an explicit grant, then allows, then revokes', () => {
    expect(policy.canFetch(new URL('https://peer.example/agent-manifest.json')).allowed).toBe(
      false,
    );
    expect(policy.grantPeer('https://peer.example')).toBe(true);
    expect(policy.canFetch(new URL('https://peer.example/agent-manifest.json')).allowed).toBe(true);
    expect(policy.revokePeer('https://peer.example')).toBe(true);
    expect(policy.canFetch(new URL('https://peer.example/agent-manifest.json')).allowed).toBe(
      false,
    );
  });

  it('never grants deny-listed origins', () => {
    expect(policy.grantPeer('https://denied-peer.invalid')).toBe(false);
    expect(
      policy.canFetch(new URL('https://denied-peer.invalid/agent-manifest.json')).allowed,
    ).toBe(false);
  });

  it('normalizes origins before comparisons (path, casing, trailing slash)', () => {
    policy.grantPeer('https://PEER2.example/some/path/');
    expect(policy.isPeerConsented('https://peer2.example')).toBe(true);
    policy.revokeAllPeers();
    expect(policy.isPeerConsented('https://peer2.example')).toBe(false);
  });

  it('rejects insecure schemes as forbidden', () => {
    expect(policy.classify(new URL('http://peer.example/x'))).toBe('forbidden');
    expect(policy.classify(new URL('javascript:alert(1)'))).toBe('forbidden');
  });
});

describe('helpers', () => {
  it('isLoopbackHost matches the upstream runtime loopback set', () => {
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('[::1]')).toBe(true);
    expect(isLoopbackHost('peer.example')).toBe(false);
    expect(isLoopbackHost('localhost.evil.com')).toBe(false);
  });

  it('isSecureEnoughOrigin allows http only on loopback', () => {
    expect(isSecureEnoughOrigin(new URL('https://x.example'))).toBe(true);
    expect(isSecureEnoughOrigin(new URL('http://localhost:1'))).toBe(true);
    expect(isSecureEnoughOrigin(new URL('http://x.example'))).toBe(false);
  });

  it('normalizeOrigin returns empty string for garbage', () => {
    expect(normalizeOrigin('')).toBe('');
    expect(normalizeOrigin('nope')).toBe('');
    expect(normalizeOrigin('https://x.example:443/path')).toBe('https://x.example');
  });
});

/**
 * Property: for any string, parsePeerNetworkUrl either rejects it or produces a
 * target whose origin is a normalized http(s) origin, whose href equals the
 * normalized URL (no query/fragment), and whose network name is exactly the
 * expected segment.
 */
describe('parsePeerNetworkUrl properties (fast-check)', () => {
  const networkName = 'fictional_publisher';
  const arbitraryString = fcString({ maxLength: 200 }).filter((s) => !s.includes('\u0000'));

  it('never returns a target that violates the structural invariants', async () => {
    const result = property(arbitraryString, (raw) => {
      const parsed = parsePeerNetworkUrl(raw, networkName);
      if (parsed === undefined) return true;
      const url = new URL(parsed.href);
      if (!['https:', 'http:'].includes(url.protocol)) return false;
      if (url.protocol === 'http:' && !isLoopbackHost(url.hostname)) return false;
      if (url.search !== '' || url.hash !== '') return false;
      if (url.username !== '' || url.password !== '') return false;
      if (parsed.origin !== url.origin) return false;
      if (parsed.networkName !== networkName) return false;
      return (
        url.pathname
          .split('/')
          .filter((segment) => segment !== '')
          .at(-1) === networkName
      );
    });
    await fcAssert(result, { numRuns: 2000 });
  });

  it('accepts every well-formed https URL that ends with the network name', async () => {
    const subdomain = stringMatching(/^[a-z][a-z0-9-]{0,10}$/).filter((s) => !s.includes('..'));
    const result = property(subdomain, nat({ max: 65535 }), (host, port) => {
      const raw = `https://${host}.example:${port}/${networkName}`;
      const parsed = parsePeerNetworkUrl(raw, networkName);
      return parsed !== undefined && parsed.origin === `https://${host}.example:${port}`;
    });
    await fcAssert(result, { numRuns: 500 });
  });
});
