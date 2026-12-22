/**
 * Real-browser security boundary verification for Open Agentic Web MVP Profile 0.2:
 *  - Router isolation (remote publisher manifest cannot replace caller's router)
 *  - Private-context filtering (unique slyData sentinel never leaks to peer or
 *    remote agent context or rendered traces)
 *  - CORS failure fail-closed
 *  - Malformed JSON, unexpected fields, unsupported protocol version fail-closed
 *  - Invalid network, missing required agent reference, circular composition,
 *    and budget exhaustion fail-closed
 */
import { expect, test } from '@playwright/test';
import {
  BRIARWOOD_NETWORK_URL,
  BRIARWOOD_ORIGIN,
  PEER_ORIGIN,
  ROUTER_ORIGIN,
  installPrivateContextSentinel,
  installTestModelSetup,
  loadRuntime,
  peerRequests,
  resetNodeRequests,
  routerRequests,
  runPeerFlow,
  setPeerMode,
  setRouterMode,
} from '../support';

const PRIVATE_SENTINEL = 'WAVEHUNTER_PRIVATE_SENTINEL_9f4a2c8e';

test.describe('security boundaries and fail-closed verification', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
    await setRouterMode('normal', request);
    await resetNodeRequests(request, BRIARWOOD_ORIGIN);
  });

  test.afterEach(async ({ request }) => {
    await setPeerMode('normal', request);
    await setRouterMode('normal', request);
  });

  test('router isolation: remote publisher manifest cannot replace the caller router', async ({
    page,
  }) => {
    const requestedUrls: string[] = [];
    page.on('request', (req) => requestedUrls.push(req.url()));

    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once', BRIARWOOD_NETWORK_URL);

    // Briarwood's manifest declares https://peer-router-must-not-be-used.invalid/v1;
    // the runtime must ignore it and use the caller's router (:4612).
    expect(requestedUrls.some((url) => url.startsWith(`${ROUTER_ORIGIN}/v1`))).toBe(true);
    expect(requestedUrls.some((url) => url.includes('peer-router-must-not-be-used.invalid'))).toBe(
      false,
    );
  });

  test('private-context filtering: unique slyData sentinel never leaks to peer requests, remote agent context, or UI traces', async ({
    page,
    request,
  }) => {
    installPrivateContextSentinel(page, PRIVATE_SENTINEL);

    const peerOutboundPayloads: string[] = [];
    page.on('request', (req) => {
      if (req.url().startsWith(PEER_ORIGIN)) {
        peerOutboundPayloads.push(req.url());
        const postData = req.postData();
        if (postData) peerOutboundPayloads.push(postData);
      }
    });

    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const resultText = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(resultText).toContain('deterministic decision');
    expect(resultText).not.toContain(PRIVATE_SENTINEL);

    // Sentinel must never appear in any HTTP request to the peer origin.
    expect(peerOutboundPayloads.join('\n')).not.toContain(PRIVATE_SENTINEL);
    const pReqs = await peerRequests(request, PEER_ORIGIN);
    expect(JSON.stringify(pReqs)).not.toContain(PRIVATE_SENTINEL);

    // Sentinel must never appear in any router call executed for the remote peer agent.
    const rReqs = await routerRequests(request);
    expect(rReqs.length).toBeGreaterThan(0);
    for (const rReq of rReqs) {
      expect(rReq.body).not.toContain(PRIVATE_SENTINEL);
    }

    // Sentinel must never leak into the security audit log or page body.
    await page.getByText('Security audit log').click();
    const auditText = (await page.getByTestId('security-audit').textContent()) ?? '';
    expect(auditText).not.toContain(PRIVATE_SENTINEL);
  });

  test('CORS failure on guidelines.json fails closed with visible error and no fabricated decision', async ({
    page,
    request,
  }) => {
    await setPeerMode('cors-block', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|rejected|error|blocked/i);
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('Peer-attested result');
  });

  test('malformed JSON guidelines payload fails closed', async ({ page, request }) => {
    await setPeerMode('malformed-json', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/rejected|failed|did not record/i);
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('Peer-attested result');
  });

  test('unexpected fields in peer guidelines payload fail closed', async ({ page, request }) => {
    await setPeerMode('unexpected-fields', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/rejected|unsupported|failed/i);
    expect(result).not.toContain('deterministic decision');
  });

  test('unsupported protocol version in peer manifest fails closed', async ({ page, request }) => {
    await setPeerMode('unsupported-protocol', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|rejected|did not record|unsupported/i);
    expect(result).not.toContain('deterministic decision');
  });

  test('invalid peer network definition fails closed', async ({ page, request }) => {
    await setPeerMode('invalid-network', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|did not record|rejected|error/i);
    expect(result).not.toContain('deterministic decision');
  });

  test('missing required agent reference in peer network fails closed', async ({
    page,
    request,
  }) => {
    await setPeerMode('missing-agent-ref', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|did not record|rejected|error/i);
    expect(result).not.toContain('deterministic decision');
  });

  test('circular agent composition fails closed', async ({ page, request }) => {
    await setPeerMode('circular-network', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|did not record|cycle|circular|rejected|error/i);
    expect(result).not.toContain('deterministic decision');
  });

  test('budget exhaustion fails closed without fabricated success', async ({ page, request }) => {
    await setPeerMode('budget-exhausted', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toMatch(/failed|did not record|budget|exhaust|limit|error/i);
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('Peer-attested result');
  });
});
