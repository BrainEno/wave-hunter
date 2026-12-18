/**
 * Redirect-hijack regression: a peer that 302-redirects its manifest to an
 * unrelated origin must fail closed, and the browser must never contact the
 * redirect target. Also covers the oversized-artifact cap and a malformed
 * peer manifest.
 */
import { expect, test } from '@playwright/test';
import {
  installTestModelSetup,
  loadRuntime,
  attackerRequests,
  peerRequests,
  runPeerFlow,
  setPeerMode,
} from '../support';

test.describe('redirect and payload security', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
  });

  test.afterEach(async ({ request }) => {
    await setPeerMode('normal', request);
  });

  test('a peer manifest redirect to a third origin fails closed and the attacker origin is never contacted', async ({
    page,
    request,
  }) => {
    await setPeerMode('redirect-manifest', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    // The hijacked content must never produce an eligibility decision, and the
    // peer call must not be reported as successful.
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('lantern-grove');
    expect(result).toMatch(/failed closed|did not record a successful call/);

    // The browser never followed the 302 to the attacker origin.
    const attacker = await attackerRequests(request);
    expect(attacker.some((entry) => entry.path === '/agent-manifest.json')).toBe(false);
    expect(
      attacker.filter((entry) => entry.method !== 'GET' || entry.path !== '/__requests'),
    ).toHaveLength(0);

    // The peer itself was contacted (the redirect came from it), but the flow
    // stopped there: no HOCON and no artifact were fetched.
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/fictional_publisher.network.json')).toBe(
      false,
    );
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(false);
  });

  test('an oversized peer artifact is rejected before any decision is rendered', async ({
    page,
    request,
  }) => {
    await setPeerMode('oversize-artifact', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    // The oversized payload must never produce an eligibility decision — the
    // response cap (unit-tested) or the network layer fails the fetch closed.
    expect(result).toContain('failed closed');
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('lantern-grove');
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(true);
  });

  test('a malformed peer manifest (missing requested network) fails closed', async ({
    page,
    request,
  }) => {
    await setPeerMode('malformed-manifest', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    expect(result).toMatch(/failed closed|did not record a successful call/);
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('lantern-grove');
    // No artifact was fetched from the malformed peer.
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(false);
  });
});
