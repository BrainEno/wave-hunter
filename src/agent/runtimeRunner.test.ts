import { afterEach, describe, expect, it, vi } from 'vitest';

const runnerUrl = new URL('../../public/runtime/runner.js', import.meta.url).href;
const { dispatchRest } = await import(runnerUrl);

afterEach(() => vi.unstubAllGlobals());

function context(decision: string) {
  return {
    baseOrigin: 'https://caller.example',
    displayOrigin: 'https://caller.example',
    slyData: { backend_token: 'test-secret-must-not-be-logged' },
    requestConsent: vi.fn().mockResolvedValue(decision),
    trace: { start: vi.fn(() => 'span'), end: vi.fn(), fail: vi.fn() },
  };
}

const entry = {
  ref: 'https://caller.example/agent#lookup',
  spec: { args: { url: 'https://api.example.test/v1/lookup', method: 'POST' } },
};

describe('vendored runtime REST toolbox boundary', () => {
  it('requires consent before external REST and does not include the secret in the prompt', async () => {
    const ctx = context('decline');
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetcher);
    const result = await dispatchRest(ctx, entry, { query: 'fiction' }, 'parent');
    expect(result).toContain('declined');
    expect(ctx.requestConsent).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'rest',
        peerOrigin: 'api.example.test',
        requestText: expect.stringContaining('Configured backend authorization will be sent'),
      }),
    );
    expect(ctx.requestConsent.mock.calls[0]?.[0]?.requestText).not.toContain('test-secret');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('sends explicit credentials only to the configured destination without following redirects', async () => {
    const ctx = context('allow');
    const response = new Response('{"ok":true}');
    Object.defineProperty(response, 'url', { value: 'https://api.example.test/v1/lookup' });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetcher);
    await expect(dispatchRest(ctx, entry, { query: 'fiction' }, 'parent')).resolves.toBe(
      '{"ok":true}',
    );
    expect(fetcher).toHaveBeenCalledWith(
      new URL('https://api.example.test/v1/lookup'),
      expect.objectContaining({
        credentials: 'omit',
        redirect: 'error',
        headers: { Authorization: 'Bearer test-secret-must-not-be-logged' },
      }),
    );
    expect(JSON.stringify(ctx.trace)).not.toContain('test-secret-must-not-be-logged');
  });
});
