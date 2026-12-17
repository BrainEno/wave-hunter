import { afterEach, describe, expect, it, vi } from 'vitest';
const runtimeRemoteUrl = new URL('../../public/runtime/remote.js', import.meta.url).href;
const { fetchManifest, fetchText } = await import(runtimeRemoteUrl);
const sandboxUrl = new URL('../../public/runtime/sandbox.js', import.meta.url).href;
const { ToolSandbox } = await import(sandboxUrl);

afterEach(() => vi.unstubAllGlobals());

function response(body: string, url: string, headers: HeadersInit = {}) {
  const result = new Response(body, { headers });
  Object.defineProperty(result, 'url', { value: url });
  return result;
}

describe('vendored runtime remote resource loader', () => {
  it('loads manifests without credentials or redirects and enforces publishing origin', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response('{"networks":[]}', 'https://peer.example/agent-manifest.json', {
        'content-type': 'application/json',
      }),
    );
    vi.stubGlobal('fetch', fetcher);
    const result = await fetchManifest('https://peer.example');
    expect(result.manifest).toEqual({ networks: [] });
    expect(fetcher).toHaveBeenCalledWith(
      new URL('https://peer.example/agent-manifest.json'),
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );
  });

  it('rejects redirected manifests and oversized network definitions', async () => {
    const redirect = vi.fn().mockRejectedValue(new TypeError('redirect rejected'));
    vi.stubGlobal('fetch', redirect);
    await expect(fetchManifest('https://peer.example')).rejects.toThrow('redirect rejected');

    const oversized = vi
      .fn()
      .mockResolvedValue(
        response('x'.repeat(1024 * 1024 + 1), 'https://peer.example/network.json'),
      );
    vi.stubGlobal('fetch', oversized);
    await expect(fetchText('https://peer.example/network.json')).rejects.toThrow(
      'response too large',
    );
  });

  it('loads coded-tool bundles through the bounded, redirect-denying transport', async () => {
    const bundleResponse = response('export const safe = true;', 'https://peer.example/tool.js');
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(bundleResponse);
    vi.stubGlobal('fetch', fetcher);
    const sandbox = new ToolSandbox({});
    await expect(sandbox._bundleSource('https://peer.example/tool.js')).resolves.toBe(
      'export const safe = true;',
    );
    expect(fetcher).toHaveBeenCalledWith(
      new URL('https://peer.example/tool.js'),
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );
  });

  it('rejects a response whose final origin differs from the requested artifact origin', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(response('{}', 'https://attacker.example/manifest.json')),
    );
    await expect(fetchManifest('https://peer.example')).rejects.toThrow('cross-origin response');
  });
});
