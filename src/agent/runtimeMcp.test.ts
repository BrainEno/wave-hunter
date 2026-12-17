import { afterEach, describe, expect, it, vi } from 'vitest';

const mcpUrl = new URL('../../public/runtime/mcp.js', import.meta.url).href;
const { McpClient } = await import(mcpUrl);

afterEach(() => vi.unstubAllGlobals());

describe('vendored runtime MCP transport', () => {
  it('omits ambient credentials and rejects HTTP redirects', async () => {
    const response = new Response('{"jsonrpc":"2.0","id":1,"result":{}}', {
      headers: { 'content-type': 'application/json' },
    });
    Object.defineProperty(response, 'url', { value: 'https://mcp.example/rpc' });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetcher);
    const client = new McpClient({
      url: 'https://mcp.example/rpc',
      headers: { Authorization: 'Bearer explicit-user-approval' },
    });
    await client._rpc('tools/list', {});
    expect(fetcher).toHaveBeenCalledWith(
      'https://mcp.example/rpc',
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError('redirect rejected')),
    );
    const redirected = new McpClient({ url: 'https://mcp.example/rpc' });
    await expect(redirected._rpc('tools/list', {})).rejects.toThrow('redirect rejected');

    const oversized = new Response('x'.repeat(1024 * 1024 + 1), {
      headers: { 'content-length': String(1024 * 1024 + 1) },
    });
    Object.defineProperty(oversized, 'url', { value: 'https://mcp.example/rpc' });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(oversized));
    const bounded = new McpClient({ url: 'https://mcp.example/rpc' });
    await expect(bounded._rpc('tools/list', {})).rejects.toThrow('1 MiB limit');
  });
});
