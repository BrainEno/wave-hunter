import { describe, expect, it, vi } from 'vitest';
import { createPeerConsentGate, fetchPeerJson, markPeerEvidenceUnverified } from './peerSecurity';

describe('peer security boundary', () => {
  it('requires a one-use consent grant for the exact reviewed origin', () => {
    const gate = createPeerConsentGate('https://peer.example');
    expect(gate.decide({ peerOrigin: 'peer.example', kind: 'network' })).toBe('decline');
    gate.approveOnce();
    expect(gate.decide({ peerOrigin: 'https://other.example', kind: 'network' })).toBe('decline');
    expect(gate.decide({ peerOrigin: 'peer.example', kind: 'network' })).toBe('allow');
    expect(gate.decide({ peerOrigin: 'peer.example', kind: 'network' })).toBe('decline');
    gate.approveOnce();
    gate.revoke();
    expect(gate.decide({ peerOrigin: 'peer.example', kind: 'network' })).toBe('decline');
  });

  it('rejects peer content served from an unexpected final origin or wrong MIME type', async () => {
    const response = new Response('{"ok":true}', {
      headers: { 'content-type': 'text/html' },
    });
    Object.defineProperty(response, 'url', { value: 'https://peer.example/guidelines.json' });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    await expect(
      fetchPeerJson(new URL('https://peer.example/guidelines.json'), fetcher),
    ).rejects.toThrow('application/json');
    expect(fetcher).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );
  });

  it('rejects oversized response bodies from their declared Content-Length', async () => {
    const response = new Response(JSON.stringify({ payload: 'x'.repeat(65 * 1024) }), {
      headers: {
        'content-type': 'application/json',
        'content-length': String(70 * 1024),
      },
    });
    Object.defineProperty(response, 'url', { value: 'https://peer.example/guidelines.json' });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    await expect(
      fetchPeerJson(new URL('https://peer.example/guidelines.json'), fetcher),
    ).rejects.toThrow('64 KiB');
  });

  it('never upgrades peer-asserted evidence to verified', () => {
    expect(
      markPeerEvidenceUnverified([{ field: 'deadline', verificationStatus: 'verified' }]),
    ).toEqual([{ field: 'deadline', verificationStatus: 'disputed' }]);
  });
});
