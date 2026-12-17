import { describe, expect, it } from 'vitest';
import {
  capResponseSize,
  FetchBlockedError,
  planCrossOriginFetch,
  verifyAndCapResponse,
} from './fetchGuard';
import { OriginTrustPolicy } from './originTrust';

const APP_ORIGIN = 'https://app.example';
const APP_HREF = 'https://app.example/index.html';

function makePolicy(): OriginTrustPolicy {
  const policy = new OriginTrustPolicy({
    appOrigin: APP_ORIGIN,
    serviceOrigins: ['https://router.example/v1'],
    deniedOrigins: ['https://denied-peer.invalid'],
  });
  policy.grantPeer('https://consented-peer.example');
  return policy;
}

describe('planCrossOriginFetch', () => {
  it('passes same-origin requests through untouched', () => {
    const plan = planCrossOriginFetch(
      '/agent-manifest.json',
      { credentials: 'same-origin' },
      makePolicy(),
      APP_HREF,
    );
    expect(plan.allowed).toBe(true);
    expect(plan.crossOrigin).toBe(false);
    expect(plan.init).toEqual({ credentials: 'same-origin' });
    expect(plan.audit.classification).toBe('same-origin');
  });

  it('allows and hardens a consented peer fetch (credentials omitted, redirects refused)', () => {
    const plan = planCrossOriginFetch(
      'https://consented-peer.example/agent-manifest.json',
      { credentials: 'include', redirect: 'follow' },
      makePolicy(),
      APP_HREF,
    );
    expect(plan.allowed).toBe(true);
    expect(plan.init?.credentials).toBe('omit');
    expect(plan.init?.redirect).toBe('error');
    expect(plan.audit.classification).toBe('peer-consented');
  });

  it('blocks an unconsented peer origin', () => {
    const plan = planCrossOriginFetch(
      'https://stranger.example/agent-manifest.json',
      undefined,
      makePolicy(),
      APP_HREF,
    );
    expect(plan.allowed).toBe(false);
    expect(plan.reason).toContain('no active consent grant');
    expect(plan.audit.classification).toBe('peer-unconsented');
  });

  it('blocks deny-listed origins even if someone grants them later', () => {
    const policy = makePolicy();
    policy.grantPeer('https://denied-peer.invalid');
    const plan = planCrossOriginFetch(
      'https://denied-peer.invalid/agent-manifest.json',
      undefined,
      policy,
      APP_HREF,
    );
    expect(plan.allowed).toBe(false);
    expect(plan.audit.classification).toBe('denied');
  });

  it('blocks insecure and exotic schemes cross-origin', () => {
    for (const url of [
      'http://stranger.example/agent-manifest.json',
      'ftp://consented-peer.example/agent-manifest.json',
      'about:blank',
    ]) {
      const plan = planCrossOriginFetch(url, undefined, makePolicy(), APP_HREF);
      expect(plan.allowed).toBe(false);
    }
  });

  it('allows the LLM router as a service origin without consent', () => {
    const plan = planCrossOriginFetch(
      'https://router.example/v1/chat/completions',
      { method: 'POST', headers: { Authorization: 'Bearer test-key' } },
      makePolicy(),
      APP_HREF,
    );
    expect(plan.allowed).toBe(true);
    expect(plan.init?.credentials).toBe('omit');
    // Authorization header intentionally preserved: the key must reach the router.
    expect((plan.init?.headers as Record<string, string>)['Authorization']).toBe('Bearer test-key');
  });

  it('hardens a Request object input (credentials/redirect overridden by init)', () => {
    const request = new Request('https://consented-peer.example/agent-manifest.json', {
      credentials: 'include',
      redirect: 'follow',
    });
    const plan = planCrossOriginFetch(request, undefined, makePolicy(), APP_HREF);
    expect(plan.allowed).toBe(true);
    expect(plan.init?.credentials).toBe('omit');
    expect(plan.init?.redirect).toBe('error');
  });

  it('fails closed for exotic-scheme string inputs', () => {
    const plan = planCrossOriginFetch('javascript:alert(1)', undefined, makePolicy(), APP_HREF);
    expect(plan.allowed).toBe(false);
    expect(plan.audit.classification).toBe('forbidden');
  });
});

describe('verifyAndCapResponse', () => {
  it('accepts a response whose origin matches the request', async () => {
    const response = new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
    const capped = await verifyAndCapResponse(
      response,
      'https://consented-peer.example/agent-manifest.json',
      1000,
    );
    expect(capped.status).toBe(200);
  });

  it('rejects a response that resolved to a different origin', async () => {
    // Construct a Response whose .url points at an attacker origin.
    const hijacked = new Response('evil');
    Object.defineProperty(hijacked, 'url', { value: 'https://attacker.example/manifest.json' });
    await expect(
      verifyAndCapResponse(hijacked, 'https://consented-peer.example/agent-manifest.json', 1000),
    ).rejects.toThrow(FetchBlockedError);
  });

  it('rejects fast when Content-Length already exceeds the cap', async () => {
    const big = new Response('x'.repeat(10), {
      headers: { 'content-length': '9999999' },
    });
    await expect(
      verifyAndCapResponse(big, 'https://consented-peer.example/hocon', 1000),
    ).rejects.toThrow(/cap/);
  });
});

describe('capResponseSize', () => {
  it('passes a small body through intact', async () => {
    const capped = capResponseSize(
      new Response('hello world'),
      100,
      'https://consented-peer.example/x',
    );
    await expect(capped.text()).resolves.toBe('hello world');
  });

  it('errors the stream when the body exceeds the cap', async () => {
    const capped = capResponseSize(
      new Response('a'.repeat(300)),
      100,
      'https://consented-peer.example/x',
    );
    await expect(capped.text()).rejects.toThrow(/cap/);
  });

  it('preserves status and headers on the capped response', async () => {
    const capped = capResponseSize(
      new Response('{"a":1}', { status: 201, headers: { 'content-type': 'application/json' } }),
      100,
      'https://consented-peer.example/x',
    );
    expect(capped.status).toBe(201);
    expect(capped.headers.get('content-type')).toBe('application/json');
  });
});
