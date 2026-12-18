/**
 * Real-browser cross-origin interoperability: the full peer flow with two
 * distinct origins (app :4173, peer :4611), a third origin as the LLM router
 * (:4612), real HTTP + CORS, real UI consent, and the provenance-stamped,
 * deterministically evaluated peer artifact.
 */
import { expect, test } from '@playwright/test';
import {
  APP_ORIGIN,
  FAKE_BYOK_KEY,
  PEER_ORIGIN,
  installTestModelSetup,
  loadRuntime,
  peerRequests,
  runPeerFlow,
  setPeerMode,
} from '../support';

test.describe('cross-origin peer interop', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
  });

  test('completes the consented cross-origin peer flow and stamps the decision as peer-attested', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    expect(result).toContain('deterministic decision');
    expect(result).toContain('lantern-grove-fiction-demo');
    expect(result).toContain('Peer-attested result');
    expect(result).toContain(`Peer origin ${PEER_ORIGIN}`);
    expect(result).toContain('sha256');
    // The attestation must not pretend the evidence was locally verified.
    expect(result).toContain('not independently verified');

    // The browser actually made cross-origin requests to the peer origin.
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/fictional_publisher.network.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(true);

    // The audit log shows the guarded cross-origin fetches.
    await page.getByText('Security audit log').click();
    const audit = await page.getByTestId('security-audit').textContent();
    expect(audit).toContain('Cross-origin fetch allowed');
    expect(audit).toContain('Peer artifact fetched from');
  });

  test('runs entirely across distinct origins (app, peer, router)', async ({ page, request }) => {
    const servedFromRouter: string[] = [];
    page.on('request', (requestEvent) => {
      if (requestEvent.url().startsWith('http://localhost:4612')) {
        servedFromRouter.push(requestEvent.url());
      }
    });
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');
    // The page origin stays the app origin.
    expect(page.url()).toContain(APP_ORIGIN);
    // LLM traffic really went to the separate router origin.
    expect(servedFromRouter.some((url) => url.includes('/chat/completions'))).toBe(true);
    // The peer origin really served the artifacts.
    const requests = await peerRequests(request);
    expect(requests.length).toBeGreaterThan(2);
  });

  test('the fake BYOK key reaches only the router origin and never the peer', async ({
    page,
    request,
  }) => {
    type Captured = { url: string; authorization: string | null };
    const captured: Captured[] = [];
    page.on('request', (requestEvent) => {
      const headers = requestEvent.headers();
      captured.push({
        url: requestEvent.url(),
        authorization: headers['authorization'] ?? null,
      });
    });
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const routerAuth = captured.filter(
      (entry) => entry.url.startsWith('http://localhost:4612') && entry.authorization !== null,
    );
    expect(routerAuth.length).toBeGreaterThan(0);
    for (const entry of routerAuth) {
      expect(entry.authorization).toBe(`Bearer ${FAKE_BYOK_KEY}`);
    }
    const keyOnNonRouter = captured.filter(
      (entry) =>
        !entry.url.startsWith('http://localhost:4612') &&
        (entry.authorization?.includes(FAKE_BYOK_KEY) ?? false),
    );
    expect(keyOnNonRouter).toEqual([]);
    // The key never travels in any URL.
    expect(captured.some((entry) => entry.url.includes(FAKE_BYOK_KEY))).toBe(false);
    // The peer server never received an authorization or cookie header.
    const requests = await peerRequests(request);
    for (const entry of requests) {
      expect(entry.authorization).toBeNull();
      expect(entry.cookie).toBeNull();
    }
  });
});
