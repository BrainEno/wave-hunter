/**
 * Live Federated Open Agentic Web (OAW) Publisher Node Discovery Engine.
 *
 * Queries decentralized HTTPS publisher origins publishing OAW Profile 0.2
 * `agent-manifest.json` + WaveHunter `guidelines.json` artifacts directly from
 * the browser after explicit user consent. Fails closed on origin mismatch,
 * non-HTTPS remote URLs, redirect hijacks, malformed schemas, or invalid
 * content types.
 */

import {
  extractEligibilityEvidenceFromPeerArtifact,
  extractSchedulerEvidenceFromPeerArtifact,
  validatePeerGuidelinesArtifact,
} from '../agent/peerResult';
import { fetchPeerArtifactJson } from '../agent/security/peerProvenance';
import { isRecord } from '../domain/validation';
import type { FederatedNodePreset, FederatedNodeQueryResult, ManifestCheckSummary } from './types';

/** Default live HTTPS Cloudflare Pages publisher nodes deployed for OAW Profile 0.2 interop. */
export const DEFAULT_FEDERATED_NODE_PRESETS: readonly FederatedNodePreset[] = [
  {
    id: 'lantern-grove',
    labelEn: 'Lantern Grove Review (Live OAW Node)',
    labelZh: 'Lantern Grove 评论（实时 OAW 节点）',
    originUrl: 'https://wh-lantern-grove-preview.pages.dev',
    networkName: 'fictional_publisher',
    genreHint: 'fiction / literary',
  },
  {
    id: 'briarwood',
    labelEn: 'Briarwood Speculative (Live OAW Node)',
    labelZh: 'Briarwood 幻想文学（实时 OAW 节点）',
    originUrl: 'https://wh-briarwood-preview.pages.dev',
    networkName: 'briarwood_speculative',
    genreHint: 'speculative',
  },
  {
    id: 'copper-harbor',
    labelEn: 'Copper Harbor Poetry (Live OAW Node)',
    labelZh: 'Copper Harbor 诗歌刊物（实时 OAW 节点）',
    originUrl: 'https://wh-copper-harbor-preview.pages.dev',
    networkName: 'copper_harbor_poetry',
    genreHint: 'poetry',
  },
] as const;

function isLoopbackHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
}

function originToIdSlug(origin: string): string {
  return origin
    .replace(/^https?:\/\//i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Validate a real magazine's official submission page URL.
 * Strictly requires HTTPS and forbids embedded credentials.
 */
export function validateOfficialSubmissionUrl(
  rawUrl: string,
): { readonly ok: true; readonly href: string } | { readonly ok: false; readonly error: string } {
  const trimmed = rawUrl.trim();
  if (trimmed === '') {
    return { ok: false, error: 'Enter an official HTTPS submission URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Expected https://magazine.example/submit' };
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, error: 'Credentials in submission URLs are forbidden.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Official submission URLs must use HTTPS.' };
  }
  return { ok: true, href: parsed.href };
}

/**
 * Validate and normalize a user-supplied Publisher Node origin URL.
 * Requires HTTPS for all remote origins; allows HTTP strictly on loopback for
 * local testing. Rejects credentials, non-HTTP(S) schemes, and malformed URLs.
 */
export function normalizePublisherNodeOrigin(
  rawUrl: string,
): { readonly ok: true; readonly origin: string } | { readonly ok: false; readonly error: string } {
  const trimmed = rawUrl.trim();
  if (trimmed === '') {
    return { ok: false, error: 'Enter a publisher node HTTPS URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Expected https://publisher.example' };
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, error: 'Credentials in publisher node URLs are forbidden.' };
  }
  if (parsed.protocol === 'https:') {
    return { ok: true, origin: parsed.origin };
  }
  if (parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname)) {
    return { ok: true, origin: parsed.origin };
  }
  return {
    ok: false,
    error: 'Remote publisher nodes must use HTTPS (plain HTTP is allowed only on loopback).',
  };
}

function inspectManifestPayload(raw: unknown, manifestUrl: string): ManifestCheckSummary {
  if (!isRecord(raw)) {
    return {
      ok: false,
      manifestUrl,
      networkNames: [],
      protocolHint: null,
      error: 'Manifest root must be a JSON object.',
    };
  }
  const networks = raw['networks'];
  const networkNames: string[] = [];
  if (Array.isArray(networks)) {
    for (const entry of networks) {
      if (isRecord(entry) && typeof entry['name'] === 'string' && entry['name'].trim() !== '') {
        networkNames.push(entry['name'].trim());
      }
    }
  } else if (isRecord(networks)) {
    for (const key of Object.keys(networks)) {
      if (key.trim() !== '') networkNames.push(key.trim());
    }
  }
  const protocolVersion =
    typeof raw['protocol_version'] === 'string'
      ? raw['protocol_version']
      : typeof raw['protocolVersion'] === 'string'
        ? raw['protocolVersion']
        : null;

  if (networkNames.length === 0) {
    return {
      ok: false,
      manifestUrl,
      networkNames: [],
      protocolHint: protocolVersion,
      error: 'agent-manifest.json declares zero named networks.',
    };
  }

  return {
    ok: true,
    manifestUrl,
    networkNames,
    protocolHint: protocolVersion,
  };
}

/**
 * Live-query a single decentralized OAW Publisher Node over HTTPS:
 * 1. Validates and pins the origin.
 * 2. Fetches `agent-manifest.json` and `guidelines.json` with `fetchPeerArtifactJson`
 *    (CORS, omit credentials, no redirects, Content-Type JSON, size cap, SHA-256).
 * 3. Validates `guidelines.json` fail-closed via `validatePeerGuidelinesArtifact`.
 * 4. Returns a first-class `FederatedOpportunityRecord` with SHA-256 provenance,
 *    latency metrics, and deterministic eligibility/scheduler evidence.
 */
export async function queryFederatedPublisherNode(
  rawOriginUrl: string,
  options?: { readonly timeoutMs?: number },
): Promise<FederatedNodeQueryResult> {
  const startedAt = Date.now();
  const normalized = normalizePublisherNodeOrigin(rawOriginUrl);
  if (!normalized.ok) {
    return {
      ok: false,
      nodeOrigin: rawOriginUrl.trim(),
      latencyMs: Date.now() - startedAt,
      error: normalized.error,
    };
  }

  const origin = normalized.origin;
  const manifestUrl = `${origin}/agent-manifest.json`;
  const guidelinesUrl = `${origin}/guidelines.json`;
  const fetchOpts =
    options?.timeoutMs !== undefined
      ? { expectedOrigin: origin, timeoutMs: options.timeoutMs }
      : { expectedOrigin: origin };

  const [manifestFetch, guidelinesFetch] = await Promise.all([
    fetchPeerArtifactJson(manifestUrl, fetchOpts),
    fetchPeerArtifactJson(guidelinesUrl, fetchOpts),
  ]);

  const latencyMs = Math.max(1, Date.now() - startedAt);

  if (!manifestFetch.ok) {
    return {
      ok: false,
      nodeOrigin: origin,
      latencyMs,
      error: `Manifest check failed: ${manifestFetch.errors.map((e) => e.message).join('; ')}`,
    };
  }

  const manifestSummary = inspectManifestPayload(manifestFetch.artifact.value, manifestUrl);
  if (!manifestSummary.ok) {
    return {
      ok: false,
      nodeOrigin: origin,
      latencyMs,
      error: manifestSummary.error ?? 'Invalid agent-manifest.json.',
    };
  }

  if (!guidelinesFetch.ok) {
    return {
      ok: false,
      nodeOrigin: origin,
      latencyMs,
      error: `Guidelines fetch failed: ${guidelinesFetch.errors.map((e) => e.message).join('; ')}`,
    };
  }

  const validated = validatePeerGuidelinesArtifact(guidelinesFetch.artifact.value);
  if (!validated.ok) {
    return {
      ok: false,
      nodeOrigin: origin,
      latencyMs,
      error: `Guidelines schema validation failed: ${validated.errors
        .map((e) => `${e.path}: ${e.message}`)
        .join('; ')}`,
    };
  }

  const payload = validated.value;
  const liveId = `live-node-${originToIdSlug(origin)}-${payload.opportunity.id}`;
  const liveOpportunity = {
    ...payload.opportunity,
    id: liveId,
  };

  const eligibilityEvidence = extractEligibilityEvidenceFromPeerArtifact(payload);
  const schedulerEvidence = extractSchedulerEvidenceFromPeerArtifact(payload);

  return {
    ok: true,
    record: {
      nodeOrigin: origin,
      networkName: manifestSummary.networkNames[0] ?? 'unknown',
      opportunity: liveOpportunity,
      checkable: {
        sourceKind: 'publisher_node_demo',
        opportunity: liveOpportunity,
        eligibilityEvidence,
        schedulerEvidence,
      },
      provenance: guidelinesFetch.artifact.provenance,
      manifest: manifestSummary,
      latencyMs,
      synthetic: payload.synthetic,
    },
  };
}
