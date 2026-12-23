import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FEDERATED_NODE_PRESETS,
  normalizePublisherNodeOrigin,
  queryFederatedPublisherNode,
  validateOfficialSubmissionUrl,
} from './federatedQuery';
import { loadDemoCatalog } from '../data/demoCatalog';

describe('Live Federated OAW Publisher Node Discovery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ships three live HTTPS Cloudflare Pages publisher node presets', () => {
    expect(DEFAULT_FEDERATED_NODE_PRESETS).toHaveLength(3);
    for (const preset of DEFAULT_FEDERATED_NODE_PRESETS) {
      expect(preset.originUrl.startsWith('https://')).toBe(true);
      expect(preset.networkName.length).toBeGreaterThan(0);
    }
  });

  it('enforces HTTPS for remote origins, permits loopback HTTP, and rejects credentials', () => {
    expect(normalizePublisherNodeOrigin('https://publisher.example/path')).toEqual({
      ok: true,
      origin: 'https://publisher.example',
    });
    expect(normalizePublisherNodeOrigin('http://127.0.0.1:4614/anything')).toEqual({
      ok: true,
      origin: 'http://127.0.0.1:4614',
    });
    expect(normalizePublisherNodeOrigin('http://remote.example').ok).toBe(false);
    expect(normalizePublisherNodeOrigin('https://user:pass@publisher.example').ok).toBe(false);
    expect(normalizePublisherNodeOrigin('javascript:alert(1)').ok).toBe(false);
  });

  it('queries a valid OAW node, verifies manifest + guidelines schema, and stamps SHA-256 provenance', async () => {
    const demo = loadDemoCatalog();
    expect(demo.ok).toBe(true);
    if (!demo.ok) return;
    const sampleOpp = demo.value.opportunities[0];
    expect(sampleOpp).toBeDefined();
    if (sampleOpp === undefined) return;

    const manifestPayload = {
      protocol_version: '0.2',
      networks: [{ name: 'briarwood_speculative', path: '/briarwood_speculative.network.json' }],
    };
    const guidelinesPayload = {
      schemaVersion: 1,
      synthetic: true,
      publication: { name: sampleOpp.publisher, fictional: true },
      opportunity: sampleOpp,
      evidence: [],
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/agent-manifest.json')) {
        return new Response(JSON.stringify(manifestPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/guidelines.json')) {
        return new Response(JSON.stringify(guidelinesPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const result = await queryFederatedPublisherNode('https://wh-briarwood-preview.pages.dev');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.record.nodeOrigin).toBe('https://wh-briarwood-preview.pages.dev');
    expect(result.record.networkName).toBe('briarwood_speculative');
    expect(result.record.opportunity.id).toBe(
      `live-node-wh-briarwood-preview-pages-dev-${sampleOpp.id}`,
    );
    expect(result.record.provenance.attestation).toBe('peer-attested');
    expect(result.record.provenance.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('strictly requires HTTPS without credentials for official magazine submission URLs', () => {
    expect(validateOfficialSubmissionUrl('https://magazine.example/submit?genre=fiction')).toEqual({
      ok: true,
      href: 'https://magazine.example/submit?genre=fiction',
    });
    expect(validateOfficialSubmissionUrl('http://127.0.0.1:4614/submit').ok).toBe(false);
    expect(validateOfficialSubmissionUrl('https://user:pass@magazine.example/submit').ok).toBe(
      false,
    );
    expect(validateOfficialSubmissionUrl('javascript:alert(1)').ok).toBe(false);
  });

  it('fails closed when manifest declares zero networks or guidelines schema is invalid', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/agent-manifest.json')) {
        return new Response(JSON.stringify({ networks: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ invalid: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const result = await queryFederatedPublisherNode('https://bad-node.example');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('zero named networks');
    }
  });
});
