/**
 * Explicit consent lifecycle in the real browser: prompt before any
 * cross-origin request, decline stops the call, session grants avoid repeated
 * prompts within the TTL, and revocation immediately re-arms the prompt.
 */
import { expect, test } from '@playwright/test';
import {
  PEER_ORIGIN,
  installTestModelSetup,
  loadRuntime,
  peerRequests,
  runPeerFlow,
  setPeerMode,
} from '../support';

test.describe('explicit consent lifecycle', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
  });

  test('declining the consent prompt stops the peer call before any artifact fetch', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);
    await runPeerFlow(page, 'decline');

    const result = await page.getByTestId('peer-result').textContent();
    expect(result).toContain('did not record a successful call');
    expect(result).not.toContain('deterministic decision');

    // The runtime asked consent BEFORE contacting the peer: only the runtime's
    // own page assets were loaded; no peer artifact fetch happened after the
    // decline. The peer saw no guidelines request at all.
    const requests = await peerRequests(request);
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(false);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(false);

    await page.getByText('Security audit log').click();
    const audit = await page.getByTestId('security-audit').textContent();
    expect(audit).toContain('User declined');
  });

  test('a session grant avoids re-prompting, and revocation re-arms the prompt', async ({
    page,
  }) => {
    await loadRuntime(page);

    // First run: explicit prompt, allow for this session.
    await runPeerFlow(page, 'allow-session');
    expect(await page.getByTestId('peer-result').textContent()).toContain('deterministic decision');

    // The grant panel shows the active session grant.
    const grants = page.getByTestId('peer-grants');
    await expect(grants).toContainText(`${PEER_ORIGIN} · network · session`);

    // Second run: no consent dialog appears (session grant applies).
    await page.getByRole('button', { name: 'Consent and run the fictional peer test' }).click();
    await expect(page.getByTestId('consent-dialog')).toBeHidden({ timeout: 5_000 });
    await expect(page.getByTestId('peer-result')).toContainText('deterministic decision', {
      timeout: 45_000,
    });

    // Revoke everything; the next run must ask again.
    await page.getByTestId('revoke-grants').click();
    await expect(grants).toContainText('No peer origins are currently authorized');
    await page.getByRole('button', { name: 'Consent and run the fictional peer test' }).click();
    await expect(page.getByTestId('consent-dialog')).toBeVisible();
    await page.getByTestId('consent-allow-once').click();
    await expect(page.getByTestId('peer-result')).toContainText('deterministic decision', {
      timeout: 45_000,
    });
  });

  test('a peer identity swap invalidates the session grant (re-prompt on next run)', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-session');
    expect(await page.getByTestId('peer-result').textContent()).toContain('deterministic decision');

    // The peer now publishes a different brand under the same origin.
    await setPeerMode('identity-swap', request);
    await page.getByRole('button', { name: 'Consent and run the fictional peer test' }).click();
    await expect(page.getByTestId('consent-dialog')).toBeHidden({ timeout: 5_000 });
    // The in-flight run still completes (it was already consented)...
    await expect(page.getByTestId('peer-result')).toContainText('deterministic decision', {
      timeout: 45_000,
    });
    // ...but the identity change was detected and the grant burned.
    await page.getByText('Security audit log').click();
    await expect(page.getByTestId('security-audit')).toContainText('identity for');
    await expect(page.getByTestId('security-audit')).toContainText('revoked');

    // The NEXT run must prompt again instead of silently reusing the grant.
    await page.getByRole('button', { name: 'Consent and run the fictional peer test' }).click();
    await expect(page.getByTestId('consent-dialog')).toBeVisible({ timeout: 30_000 });
  });
});
