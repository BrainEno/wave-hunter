/**
 * The production document ships an enforcing Content-Security-Policy (injected
 * at build time). This spec proves — in the real browser — that the CSP is
 * actually present in the served document and that the full app surface
 * (runtime boot, consented cross-origin peer run, provenance attestation, and
 * the local action receipt flow) runs WITHOUT a single CSP violation.
 */
import { expect, test } from '@playwright/test';
import { installTestModelSetup, loadRuntime, setPeerMode, runPeerFlow } from '../support';

test.describe('enforcing content security policy', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
  });

  test.afterEach(async ({ request }) => {
    await setPeerMode('normal', request);
  });

  test('the served document carries an enforcing CSP and the full flows run without violations', async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });
    page.on('pageerror', (error) => {
      if (error.message.includes('Content Security Policy')) violations.push(error.message);
    });

    await page.goto('/');
    // The build-time CSP plugin must actually be in the served HTML.
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
    const policy = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("default-src 'none'");

    // Exercise the full surface: runtime boot + consented cross-origin peer
    // run with provenance attestation, then the local action receipt flow.
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once');
    await expect(page.getByTestId('peer-result')).toContainText('deterministic decision');
    await expect(page.getByTestId('peer-result')).toContainText('Peer-attested');

    await page.getByRole('button', { name: 'Run fixed local catalog request' }).click();
    await expect(page.getByTestId('local-result')).toContainText('proposed catalog search', {
      timeout: 45_000,
    });

    expect(violations).toEqual([]);
  });
});
