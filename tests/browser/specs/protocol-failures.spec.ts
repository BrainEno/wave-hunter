/**
 * Protocol-failure security behaviors under real network conditions:
 *  - an artifact served with the wrong content type is rejected (provenance
 *    layer fails closed even when the bytes look like JSON);
 *  - a model transport that dies mid-stream produces an honest failure and
 *    never a fabricated success (and no artifact is fetched);
 *  - a plain-http peer URL outside loopback is rejected by the pinned URL
 *    parser in the real UI (protocol-downgrade prevention).
 */
import { expect, test } from '@playwright/test';
import {
  installTestModelSetup,
  loadRuntime,
  peerRequests,
  runPeerFlow,
  setPeerMode,
  setRouterMode,
} from '../support';

test.describe('protocol failures fail honestly', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
    await setRouterMode('normal', request);
  });

  test.afterEach(async ({ request }) => {
    await setPeerMode('normal', request);
    await setRouterMode('normal', request);
  });

  test('a peer artifact served as text/html is rejected by the provenance layer', async ({
    page,
    request,
  }) => {
    await setPeerMode('artifact-html', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    // The provenance layer's content-type check rejects the payload even
    // though the body bytes are valid JSON.
    expect(result).toContain('Peer artifact rejected');
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('peer-attested');
  });

  test('a model transport that dies mid-stream yields an honest failure, not a fabricated success', async ({
    page,
    request,
  }) => {
    await setRouterMode('sse-abort', request);
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');

    const result = await page.getByTestId('peer-result').textContent();
    expect(result).toMatch(/did not record a successful call|failed closed/);
    expect(result).not.toContain('deterministic decision');
    expect(result).not.toContain('peer-attested');

    // The peer manifest was requested (consent was granted), but the run
    // stopped before any artifact was fetched.
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(false);
  });

  test('a plain-http peer URL outside loopback is rejected in the UI (no downgrade)', async ({
    page,
  }) => {
    await loadRuntime(page);
    await page
      .getByLabel('Fictional peer network HTTPS URL')
      .fill('http://insecure-peer.example/fictional_publisher');

    // Live validation note: HTTPS is mandatory outside loopback.
    const note = page.locator('.agent-workbench__peer-error');
    await expect(note).toContainText('must use HTTPS');

    // The consent review card must never appear for the rejected URL.
    await expect(page.getByRole('group', { name: 'Peer contact consent' })).toHaveCount(0);
  });
});
