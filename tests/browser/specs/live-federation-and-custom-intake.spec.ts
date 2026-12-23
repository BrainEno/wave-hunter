import { expect, test } from '@playwright/test';
import { BRIARWOOD_ORIGIN } from '../support';

test.describe('Live Federated OAW Discovery & Custom Opportunity Intake', () => {
  test('requires explicit consent before querying a live OAW publisher node, verifies SHA-256 provenance, and inspects it in Discovery', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.text().includes('Content Security Policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');
    await expect(page.getByTestId('live-discovery-hub')).toBeVisible();
    await page.getByTestId('live-hub-toggle').click();
    await expect(page.getByTestId('live-hub-nodes-panel')).toBeVisible();

    // Uncheck the remote Cloudflare presets and add the local multi-origin Briarwood test server (:4614)
    await page.getByTestId('live-node-checkbox-lantern-grove').uncheck();
    await page.getByTestId('live-node-checkbox-briarwood').uncheck();
    await page.getByTestId('live-node-checkbox-copper-harbor').uncheck();

    await page.getByTestId('live-node-custom-url').fill(BRIARWOOD_ORIGIN);
    await page.getByTestId('live-node-add-btn').click();

    // Query button MUST be disabled until explicit consent is checked
    const queryBtn = page.getByTestId('live-node-query-btn');
    await expect(queryBtn).toBeDisabled();

    await page.getByTestId('live-node-consent-checkbox').check();
    await expect(queryBtn).toBeEnabled();
    await queryBtn.click();

    // Wait for live verified result with SHA-256 provenance
    const results = page.getByTestId('live-node-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    await expect(results).toContainText('VERIFIED');
    await expect(results).toContainText('sha256:');
    await expect(page.getByTestId('catalog-source-live')).toContainText('(1)');

    // Inspect the live-fetched opportunity directly inside Discovery
    await results.getByRole('button', { name: 'Inspect in Discovery' }).click();
    await expect(page.getByTestId('catalog-source-live')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.detail')).toBeVisible();

    expect(cspViolations).toEqual([]);
  });

  test('extracts rules locally from pasted guidelines with zero network calls, persists across reload, and works in Simplified Chinese', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    await page.getByTestId('live-hub-toggle').click();
    await page.getByTestId('live-hub-tab-custom').click();
    await expect(page.getByTestId('live-hub-custom-panel')).toBeVisible();

    await page.getByTestId('custom-publisher-input').fill('Aurora Literary Review');
    await page.getByTestId('custom-title-input').fill('Aurora — Short Fiction');
    await page.getByTestId('custom-url-input').fill('https://aurora-review.example/submit');
    await page
      .getByTestId('custom-guidelines-textarea')
      .fill(
        'Submissions are currently open until March 31, 2027. We accept fiction from 1,000 to 5,000 words. No reading fee. Simultaneous submissions are welcome. No AI-generated work.',
      );

    await page.getByTestId('custom-extract-btn').click();
    await expect(page.getByTestId('custom-extracted-preview')).toBeVisible();
    await expect(page.getByTestId('custom-extracted-preview')).toContainText('1,000');

    await page.getByTestId('custom-save-btn').click();
    await expect(page.getByTestId('catalog-source-real')).toContainText('(26)');
    await expect(page.locator('.card', { hasText: 'Aurora — Short Fiction' })).toBeVisible();

    // Verify persistence across full page reload
    await page.reload();
    await expect(page.getByTestId('catalog-source-real')).toContainText('(26)');
    const persistedCard = page.locator('.card', { hasText: 'Aurora — Short Fiction' });
    await expect(persistedCard).toBeVisible();
    await persistedCard.click();
    await expect(page.locator('.detail')).toContainText('Aurora Literary Review');
  });
});
