import { describe, expect, it, vi } from 'vitest';

const runtimeEngineUrl = new URL('../../public/runtime/engine.js', import.meta.url).href;
const runtimeEngineModule = await import(runtimeEngineUrl);
const Engine = runtimeEngineModule.Engine as unknown as new (options: { originUrl: string }) => {
  onConsent?: (info: { readonly peerOrigin: string; readonly kind?: string }) => Promise<string>;
  requestConsent(info: { readonly peerOrigin: string; readonly kind?: string }): Promise<string>;
  _assertAllowedPeer(target: string, manifest: unknown): void;
};

describe('deployed runtime consent policy', () => {
  it('defaults to deny and treats legacy persistent consent as denial', async () => {
    const engine = new Engine({ originUrl: 'https://caller.example' });
    expect(await engine.requestConsent({ peerOrigin: 'peer.example' })).toBe('decline');
    engine.onConsent = vi.fn().mockResolvedValue('always');
    expect(await engine.requestConsent({ peerOrigin: 'peer.example' })).toBe('decline');
    expect(engine.onConsent).toHaveBeenCalledTimes(1);
  });

  it('requires fresh approval on every call and only accepts an explicit allow', async () => {
    const engine = new Engine({ originUrl: 'https://caller.example' });
    engine.onConsent = vi.fn().mockResolvedValueOnce('allow').mockResolvedValueOnce(undefined);
    const info = { peerOrigin: 'peer.example', kind: 'network' };
    expect(await engine.requestConsent(info)).toBe('allow');
    expect(await engine.requestConsent(info)).toBe('decline');
    expect(engine.onConsent).toHaveBeenCalledTimes(2);
  });

  it('rejects plain HTTP for external peer targets despite open peer policy', () => {
    const engine = new Engine({ originUrl: 'https://caller.example' });
    expect(() =>
      engine._assertAllowedPeer('http://peer.example/network', {
        peer_policy: { mode: 'open', deny_origins: [] },
      }),
    ).toThrow('must use HTTPS');
  });
});
