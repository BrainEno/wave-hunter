const MAX_PEER_ARTIFACT_BYTES = 64 * 1024;
const PEER_FETCH_TIMEOUT_MS = 10_000;

export interface PeerConsentRequest {
  readonly peerOrigin: string;
  readonly kind?: string;
}

/** A single-use grant bound to the reviewed peer host; no persistent allow-list. */
export function createPeerConsentGate(expectedOrigin: string): {
  readonly approveOnce: () => void;
  readonly decide: (request: PeerConsentRequest) => 'allow' | 'decline';
  readonly revoke: () => void;
} {
  let armed = false;
  const expected = new URL(expectedOrigin);
  return {
    approveOnce() {
      armed = true;
    },
    decide(request) {
      if (!armed) return 'decline';
      let requested: URL;
      try {
        requested = new URL(
          request.peerOrigin.includes('://')
            ? request.peerOrigin
            : `${expected.protocol}//${request.peerOrigin}`,
        );
      } catch {
        return 'decline';
      }
      if (requested.origin !== expected.origin) return 'decline';
      armed = false;
      return 'allow';
    },
    revoke() {
      armed = false;
    },
  };
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes)
    throw new Error('Peer artifact exceeds the 64 KiB response limit.');
  if (response.body === null) throw new Error('Peer artifact response has no body.');

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error('Peer artifact exceeds the 64 KiB response limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** Fetch untrusted public peer JSON without credentials, redirects, or unbounded bodies. */
export async function fetchPeerJson(url: URL, fetcher: typeof fetch = fetch): Promise<unknown> {
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')
    throw new Error('Peer artifact URLs must use HTTPS.');
  if (url.username || url.password || url.hash)
    throw new Error('Peer artifact URL is not allowed.');
  const response = await fetcher(url, {
    method: 'GET',
    mode: 'cors',
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(PEER_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Peer artifact fetch failed with HTTP ${response.status}.`);
  if (new URL(response.url).origin !== url.origin)
    throw new Error('Peer artifact resolved to a different origin; refusing to use it.');
  if (
    !/^application\/(?:[a-z0-9.+-]*\+)?json\s*(?:;|$)/i.test(
      response.headers.get('content-type') ?? '',
    )
  )
    throw new Error('Peer artifact must be served as application/json.');
  const text = await readBoundedText(response, MAX_PEER_ARTIFACT_BYTES);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('Peer artifact is not valid JSON.');
  }
}

/** Peer assertions are never treated as independently verified evidence. */
export function markPeerEvidenceUnverified(evidence: readonly unknown[]): readonly unknown[] {
  return evidence.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return item;
    return { ...item, verificationStatus: 'disputed' };
  });
}
