/**
 * Runtime fetch guard — the network boundary for the vendored nsDeploy runtime.
 *
 * Upstream runtime code (`public/runtime/`) performs its own `fetch` calls with
 * default settings: redirects are silently followed and credentials follow the
 * browser default. Because the runtime is vendored verbatim, WaveHunter
 * enforces its Origin Trust Policy by wrapping `window.fetch` while the runtime
 * is active:
 *
 * - Same-origin requests pass through untouched.
 * - Cross-origin requests must pass the Origin Trust Policy (denied or
 *   unconsented origins are blocked), are forced to `credentials: "omit"` and
 *   `redirect: "error"`, and their responses are verified (`response.url`
 *   origin must equal the request origin) and size-capped.
 * - Every cross-origin decision is recorded in the security audit log.
 *
 * Forcing `redirect: "error"` closes R1: no peer fetch can be silently
 * redirected to a different origin, so the consented origin is always the
 * origin the content actually came from. Same-origin redirects are therefore
 * also refused for cross-origin requests (fail closed, simple to audit);
 * peers publish static artifacts and have no legitimate redirect need.
 *
 * The guard is installed once per runtime boot and uninstalled on teardown. The
 * size cap is enforced on the response body stream, so an oversized peer
 * manifest/HOCON/bundle fails the individual fetch instead of exhausting the
 * tab.
 */

import type { ValidationError } from '../../domain/validation';
import { recordAudit } from './audit';
import {
  isSecureEnoughOrigin,
  OriginTrustPolicy,
  resolveFetchInput,
  type TrustDecision,
} from './originTrust';

export const DEFAULT_CROSS_ORIGIN_MAX_BYTES = 1_000_000;

export interface FetchGuardOptions {
  readonly policy: OriginTrustPolicy;
  /** Response body cap for cross-origin responses. Default 1 MiB. */
  readonly maxResponseBytes?: number;
}

export interface FetchAuditRecord {
  readonly url: string;
  readonly origin: string;
  readonly classification: string;
  readonly allowed: boolean;
  readonly reason?: string;
  readonly credentials: RequestCredentials;
  readonly redirect: RequestRedirect;
}

export interface FetchPlan {
  readonly allowed: boolean;
  readonly reason?: string;
  /** Input/init to hand to the original fetch (sanitized for cross-origin). */
  readonly input: string | URL | Request;
  readonly init: RequestInit | undefined;
  readonly audit: FetchAuditRecord;
  readonly crossOrigin: boolean;
}

/**
 * Pure decision core: classify a fetch call and produce the sanitized
 * input/init plus the audit record. Exported for exhaustive unit testing
 * without a browser.
 */
export function planCrossOriginFetch(
  input: string | URL | Request,
  init: RequestInit | undefined,
  policy: OriginTrustPolicy,
  locationHref: string | undefined,
): FetchPlan {
  const resolved = resolveFetchInput(input, locationHref);
  const fallbackUrl = new URL('about:blank');
  const url = resolved?.url ?? fallbackUrl;
  const credentials = resolved?.credentials ?? 'same-origin';
  const redirect = resolved?.redirect ?? 'follow';
  const crossOrigin =
    locationHref === undefined ? true : new URL(locationHref).origin !== url.origin;

  if (!crossOrigin) {
    return {
      allowed: true,
      input,
      init,
      crossOrigin,
      audit: {
        url: url.href,
        origin: url.origin,
        classification: 'same-origin',
        allowed: true,
        credentials,
        redirect,
      },
    };
  }

  const decision: TrustDecision = policy.canFetch(url);
  const schemeOk = isSecureEnoughOrigin(url);
  if (!schemeOk && decision.allowed) {
    return finish({
      allowed: false,
      reason: `Origin ${url.origin} is not allowed by the origin trust policy (HTTPS required outside loopback).`,
    });
  }
  return finish(decision);

  function finish(decisionLocal: TrustDecision): FetchPlan {
    const classification = policy.classify(url);
    const audit: FetchAuditRecord = {
      url: url.href,
      origin: url.origin,
      classification,
      allowed: decisionLocal.allowed,
      ...(decisionLocal.reason !== undefined ? { reason: decisionLocal.reason } : {}),
      credentials,
      redirect,
    };
    if (!decisionLocal.allowed) {
      return {
        allowed: false,
        ...(decisionLocal.reason !== undefined ? { reason: decisionLocal.reason } : {}),
        input,
        init,
        audit,
        crossOrigin,
      };
    }
    // Cross-origin requests are hardened: no implicit credentials, no
    // redirect-following, regardless of what the caller asked for.
    const sanitizedInit: RequestInit = {
      ...(init ?? {}),
      credentials: 'omit',
      redirect: 'error',
    };
    let plannedInput: string | URL | Request = input;
    if (input instanceof Request && input.url !== url.href) {
      plannedInput = url.href;
    }
    return { allowed: true, input: plannedInput, init: sanitizedInit, audit, crossOrigin };
  }
}

export interface FetchGuard {
  /** Restore the original window.fetch. Idempotent. */
  readonly uninstall: () => void;
}

interface GuardWindow {
  fetch: typeof fetch;
}

/**
 * Wrap window.fetch with the policy. The original fetch is kept on the guard
 * closure; uninstall restores it. Re-installation over an already-installed
 * guard is refused (one guard at a time keeps the boundary auditable).
 */
export function installFetchGuard(options: FetchGuardOptions): FetchGuard {
  const maxBytes = options.maxResponseBytes ?? DEFAULT_CROSS_ORIGIN_MAX_BYTES;
  const host = window as unknown as GuardWindow & { __wavehunterFetchGuard?: unknown };
  if (host.__wavehunterFetchGuard !== undefined) {
    throw new Error('A fetch guard is already installed; refusing to stack guards.');
  }
  const original = host.fetch.bind(host);
  const locationHref = typeof location !== 'undefined' ? location.href : undefined;

  const guarded: typeof fetch = (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const plan = planCrossOriginFetch(input, init, options.policy, locationHref);
    recordAudit({
      kind: 'fetch',
      allowed: plan.allowed,
      summary: plan.allowed
        ? `Cross-origin fetch allowed: ${plan.audit.origin}`
        : `Cross-origin fetch blocked: ${plan.audit.origin}`,
      detail: {
        url: plan.audit.url,
        classification: plan.audit.classification,
        ...(plan.reason !== undefined ? { reason: plan.reason } : {}),
      },
    });
    if (!plan.allowed) {
      return Promise.reject(
        new FetchBlockedError(
          plan.reason ?? `Fetch to ${plan.audit.url} was blocked by the origin trust policy.`,
          plan.audit,
        ),
      );
    }
    return original(plan.input, plan.init).then((response) =>
      verifyAndCapResponse(response, plan.audit.url, maxBytes),
    );
  };

  host.fetch = guarded;
  host.__wavehunterFetchGuard = true;
  let uninstalled = false;
  return {
    uninstall: () => {
      if (uninstalled) return;
      uninstalled = true;
      host.fetch = original;
      delete host.__wavehunterFetchGuard;
    },
  };
}

/** Error thrown when the guard blocks or rejects a cross-origin fetch. */
export class FetchBlockedError extends Error {
  readonly audit: FetchAuditRecord;

  constructor(message: string, audit: FetchAuditRecord) {
    super(message);
    this.name = 'FetchBlockedError';
    this.audit = audit;
  }
}

/**
 * Post-response verification + size cap. Public so tests can exercise the
 * stream logic directly with constructed Response objects.
 */
export async function verifyAndCapResponse(
  response: Response,
  requestUrl: string,
  maxBytes: number,
): Promise<Response> {
  // A service worker or opaque layer must never smuggle us to another origin.
  const responseUrl = response.url === '' ? requestUrl : response.url;
  let responseOrigin: string;
  try {
    responseOrigin = new URL(responseUrl).origin;
  } catch {
    throw new FetchBlockedError(`Blocked fetch response with unparseable URL "${responseUrl}".`, {
      url: requestUrl,
      origin: 'unknown',
      classification: 'violation',
      allowed: false,
      reason: 'unparseable response url',
      credentials: 'omit',
      redirect: 'error',
    });
  }
  const requestOrigin = new URL(requestUrl).origin;
  if (responseOrigin !== requestOrigin) {
    recordAudit({
      kind: 'violation',
      allowed: false,
      summary: `Fetch response origin ${responseOrigin} does not match request origin ${requestOrigin}; response discarded.`,
      detail: { url: responseUrl },
    });
    throw new FetchBlockedError(
      `Fetch response for ${requestUrl} resolved to a different origin (${responseOrigin}); refusing to use it.`,
      {
        url: responseUrl,
        origin: responseOrigin,
        classification: 'cross-origin-response',
        allowed: false,
        reason: 'response origin mismatch',
        credentials: 'omit',
        redirect: 'error',
      },
    );
  }
  return capResponseSize(response, maxBytes, requestUrl);
}

function blockedAudit(url: string, reason: string): FetchAuditRecord {
  return {
    url,
    origin: 'unknown',
    classification: 'oversized-response',
    allowed: false,
    reason,
    credentials: 'omit',
    redirect: 'error',
  };
}

/** Enforce the response body cap; large Content-Length fails fast. */
export function capResponseSize(
  response: Response,
  maxBytes: number,
  requestUrl: string,
): Response {
  const contentLengthHeader = response.headers.get('content-length');
  const contentLength = contentLengthHeader === null ? 0 : Number(contentLengthHeader);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    recordAudit({
      kind: 'violation',
      allowed: false,
      summary: `Cross-origin response of ${contentLength} bytes exceeds the ${maxBytes}-byte cap; discarded.`,
      detail: { url: response.url === '' ? requestUrl : response.url },
    });
    throw new FetchBlockedError(
      `Response from ${response.url === '' ? requestUrl : response.url} exceeded the ${maxBytes}-byte cross-origin cap.`,
      blockedAudit(response.url === '' ? requestUrl : response.url, 'oversized response'),
    );
  }
  if (!response.body) return response;

  let total = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxBytes) {
        recordAudit({
          kind: 'violation',
          allowed: false,
          summary: `Streaming response exceeded the ${maxBytes}-byte cross-origin cap after ${total} bytes; stream aborted.`,
          detail: { url: response.url === '' ? requestUrl : response.url },
        });
        controller.error(
          new FetchBlockedError(
            `Response from ${response.url === '' ? requestUrl : response.url} exceeded the ${maxBytes}-byte cross-origin cap.`,
            blockedAudit(response.url === '' ? requestUrl : response.url, 'oversized response'),
          ),
        );
        return;
      }
      controller.enqueue(chunk);
    },
  });
  const capped = new Response(response.body.pipeThrough(counter), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
  return capped;
}

/** Collect validation errors in the same style as the rest of the codebase. */
export function describeFetchBlock(error: unknown): string {
  if (error instanceof FetchBlockedError) return error.message;
  if (error instanceof TypeError) {
    return `Network request failed closed (possible redirect or CORS refusal): ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Convenience for callers that want failures as ValidationErrors. */
export function fetchBlockErrors(error: unknown): ValidationError[] {
  return [{ path: 'fetch', message: describeFetchBlock(error) }];
}
