/**
 * Security-boundary regression tests for the OAW runtime integration.
 *
 * These tests exercise the vendored nsDeploy runtime's PURE functions (no
 * DOM, no network) to pin the security invariants required by Profile 0.2:
 * - Router inheritance: a peer inherits the caller's router and never the
 *   caller's BYOK key.
 * - BYOK isolation: a real key only upgrades the top router; peers stay on
 *   the caller's (non-BYOK) route.
 * - Private-context (sly_data) filtering: only declared keys cross a
 *   boundary; undeclared keys are dropped; redaction keeps keys, drops values.
 * - Peer consent policy: open mode allows http(s) origins, denies listed
 *   origins, rejects non-http(s); closed mode requires explicit declaration.
 * - Fail-closed: missing router or unsupported target throws rather than
 *   silently proceeding.
 *
 * The runtime is loaded from `public/runtime/` (a static asset). These pure
 * functions are ES module exports; vitest resolves them by relative path.
 */

import { describe, expect, it } from 'vitest';
import {
  selectTopRouter,
  selectPeerRouter,
  manifestAllowsPeer,
} from '../../public/runtime/engine.js';
import {
  filterSlyData,
  redactSlyData,
  allowedDownstreamSly,
  allowedUpstreamSly,
} from '../../public/runtime/kernel.js';
import { assertModelForRouter } from '../../public/runtime/model.js';

describe('OAW security — router inheritance & BYOK isolation', () => {
  const manifestMock = {
    llm_router: { base_url: 'browser://mock', mock: true },
  } as const;

  it('keyless default selects the deterministic mock router (fail-closed, no network)', () => {
    const router = selectTopRouter(manifestMock, undefined, undefined, '');
    expect(router.mock).toBe(true);
    expect(router.upgradedToByok).toBe(false);
  });

  it('a real API key with no byok_router fails closed (does not silently use mock)', () => {
    // The manifest publishes no byok_router, so a real key must be rejected.
    expect(() => selectTopRouter(manifestMock, undefined, 'sk-real-key', '')).toThrowError(
      /no AI provider route/,
    );
  });

  it('a real API key upgrades only the top router to BYOK', () => {
    const manifest = {
      llm_router: { mock: true, byok_router: 'https://llm.example.test/v1' },
    } as const;
    const router = selectTopRouter(manifest, undefined, 'sk-real-key', '');
    expect(router.upgradedToByok).toBe(true);
    expect(router.mock).toBe(false);
    expect(router.baseUrl).toBe('https://llm.example.test/v1');
  });

  it('a peer inherits the caller router and never the BYOK key', () => {
    // The caller is on the mock router (no BYOK). The peer must inherit
    // exactly the caller's router — mock, not BYOK.
    const callerRouter = selectTopRouter(manifestMock, undefined, undefined, '');
    const peerRouter = selectPeerRouter(callerRouter);
    expect(peerRouter.baseUrl).toBe(callerRouter.baseUrl);
    expect(peerRouter.mock).toBe(true);
    expect(peerRouter.upgradedToByok ?? false).toBe(false);
    // The peer router carries no credential — only the caller holds the key.
    expect(peerRouter).not.toHaveProperty('apiKey');
    expect(peerRouter).not.toHaveProperty('byokKey');
  });

  it('a peer router with no active caller router fails closed', () => {
    expect(() =>
      selectPeerRouter({ baseUrl: '', mock: false, upgradedToByok: false }),
    ).toThrowError(/no active LLM router/);
  });

  it('model assertion fails closed: a placeholder model on a real route throws', () => {
    // A real (non-mock) router with no real model name must be rejected,
    // not silently sent to a provider.
    expect(() => assertModelForRouter('', false, 'llm.example.test')).toThrowError(
      /model is required/,
    );
  });

  it('model assertion permits any model on the mock route (no provider call)', () => {
    // The mock router does not contact a provider, so it accepts any model.
    expect(() => assertModelForRouter('gpt-real', true, '')).not.toThrow();
  });
});

describe('OAW security — private-context (sly_data) filtering', () => {
  const sly = { apiKey: 'secret-value', query: 'fiction', debug: 'x' };

  it('redactSlyData keeps keys but drops values', () => {
    const redacted = redactSlyData(sly);
    expect(Object.keys(redacted).sort()).toEqual(['apiKey', 'debug', 'query']);
    expect(Object.values(redacted).every((v) => v === '<redacted>')).toBe(true);
  });

  it('filterSlyData passes only declared keys across a boundary', () => {
    const out = filterSlyData(sly, ['query']);
    expect(out).toEqual({ query: 'fiction' });
    // The sensitive key did NOT cross the boundary.
    expect(out).not.toHaveProperty('apiKey');
    expect(out).not.toHaveProperty('debug');
  });

  it('filterSlyData with no allow-list drops everything', () => {
    expect(filterSlyData(sly, [])).toEqual({});
    expect(filterSlyData(sly, undefined)).toEqual({});
  });

  it('filterSlyData with "*" passes the full set', () => {
    expect(filterSlyData(sly, ['*'])).toEqual(sly);
  });

  it('agent allow blocks drive downstream/upstream sly_data filtering', () => {
    const agent = {
      allow: {
        to_downstream: { sly_data: ['query'] },
        to_upstream: { sly_data: ['*'] },
      },
    };
    expect(allowedDownstreamSly(agent)).toEqual(['query']);
    expect(allowedUpstreamSly(agent)).toEqual(['*']);
    expect(allowedDownstreamSly({})).toBeNull();
    expect(allowedUpstreamSly({})).toBeNull();
  });
});

describe('OAW security — peer consent policy (manifestAllowsPeer)', () => {
  const openManifest = {
    peer_policy: { mode: 'open', deny_origins: [] },
  } as const;
  const closedManifest = {
    peer_policy: { mode: 'closed', deny_origins: [] },
  } as const;

  it('open policy allows an http(s) target', () => {
    expect(manifestAllowsPeer('https://peer.example.test/net', openManifest)).toBe(true);
    expect(manifestAllowsPeer('http://peer.example.test/net', openManifest)).toBe(true);
  });

  it('open policy rejects non-http(s) targets', () => {
    expect(manifestAllowsPeer('javascript:alert(1)', openManifest)).toBe(false);
    expect(manifestAllowsPeer('file:///etc/passwd', openManifest)).toBe(false);
    expect(manifestAllowsPeer('not a url', openManifest)).toBe(false);
  });

  it('open policy denies listed origins', () => {
    const manifest = {
      peer_policy: {
        mode: 'open',
        deny_origins: ['https://evil.example.test'],
      },
    } as const;
    expect(manifestAllowsPeer('https://evil.example.test/net', manifest)).toBe(false);
    expect(manifestAllowsPeer('https://other.example.test/net', manifest)).toBe(true);
  });

  it('closed policy requires an explicit allowed_peer declaration', () => {
    expect(manifestAllowsPeer('https://peer.example.test/net', closedManifest)).toBe(false);
    const declared = {
      peer_policy: { mode: 'closed', deny_origins: [] },
      allowed_peers: ['https://peer.example.test'],
    } as const;
    expect(manifestAllowsPeer('https://peer.example.test/net', declared)).toBe(true);
  });

  it('runtime-allowed peers satisfy a closed policy', () => {
    const allowed = new Set(['https://peer.example.test']);
    expect(manifestAllowsPeer('https://peer.example.test/net', closedManifest, allowed)).toBe(true);
  });
});
