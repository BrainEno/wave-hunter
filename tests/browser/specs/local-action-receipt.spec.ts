/**
 * Local (same-origin) action flow in the real browser: fixed structural
 * request → validated CRUSE proposal → explicit user confirmation → action
 * receipt. This exercises the real runtime action registry, presentation
 * validation, and receipt plumbing.
 */
import { expect, test } from '@playwright/test';
import { installTestModelSetup, loadRuntime, setPeerMode } from '../support';

test.describe('local site-action receipt flow', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setPeerMode('normal', request);
  });

  test('proposes a validated site action and records a receipt after confirmation', async ({
    page,
  }) => {
    await loadRuntime(page);
    await page.getByRole('button', { name: 'Run fixed local catalog request' }).click();
    await expect(page.getByTestId('local-result')).toContainText('proposed catalog search', {
      timeout: 45_000,
    });

    await page.getByRole('button', { name: 'Review proposed site action' }).click();
    // The runtime's own confirmation dialog (host-side review of the exact
    // payload) must appear before execution.
    const confirm = page.getByRole('button', { name: 'Confirm actions' });
    await expect(confirm).toBeVisible({ timeout: 15_000 });
    await confirm.click();

    const receipt = await page.getByTestId('action-receipt').textContent();
    expect(receipt).toContain('search_opportunities');
    expect(receipt).toContain('succeeded');
    expect(receipt).toContain('requestId');
    // The receipt carries the real search result data.
    expect(receipt).toContain('id');
  });

  test('cancelling the confirmation records no successful receipt', async ({ page }) => {
    await loadRuntime(page);
    await page.getByRole('button', { name: 'Run fixed local catalog request' }).click();
    await expect(page.getByTestId('local-result')).toContainText('proposed catalog search', {
      timeout: 45_000,
    });
    await page.getByRole('button', { name: 'Review proposed site action' }).click();
    const cancel = page.getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeVisible({ timeout: 15_000 });
    await cancel.click();
    await expect(page.getByTestId('action-receipt')).toContainText('declined or cancelled');
  });
});
