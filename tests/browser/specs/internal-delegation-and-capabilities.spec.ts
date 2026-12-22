/**
 * Real-browser verification of:
 *  1. Genuine internal two-agent delegation through the vendored nsDeploy
 *     runtime (`wave_hunter_assistant` -> `publisher_evidence_normalizer`).
 *  2. Deterministic capability execution (`check_eligibility`) registered with
 *     the official nsDeploy runtime and gated through CRUSE action confirmation.
 */
import { expect, test } from '@playwright/test';
import { installTestModelSetup, loadRuntime, routerRequests, setRouterMode } from '../support';

test.describe('internal two-agent delegation and deterministic capabilities', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setRouterMode('normal', request);
  });

  test('delegates to internal publisher_evidence_normalizer through the real nsDeploy runtime', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);
    await page.getByRole('button', { name: 'Run internal evidence normalization' }).click();

    const result = page.getByTestId('internal-delegation-result');
    await expect(result).toBeVisible({ timeout: 45_000 });
    await expect(result).not.toContainText('Delegating to internal', { timeout: 60_000 });

    const text = (await result.textContent()) ?? '';
    expect(text).toContain('Internal delegation verified');
    expect(text).toContain('publisher_evidence_normalizer');
    expect(text).toContain('provenancePreserved');
    expect(text).toContain('true');
    expect(text).not.toContain('manuscript');

    // Verify the test router actually handled both the parent agent turn and
    // the delegated internal helper agent turn.
    const calls = await routerRequests(request);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls.some((call) => call.body.includes('internal publisher evidence normalizer'))).toBe(
      true,
    );
  });

  test('executes registered check_eligibility capability via CRUSE confirmation and returns deterministic receipt', async ({
    page,
  }) => {
    await loadRuntime(page);
    await page.getByRole('button', { name: 'Run deterministic eligibility check' }).click();
    await expect(page.getByTestId('local-result')).toContainText('proposed', {
      timeout: 45_000,
    });

    await page.getByRole('button', { name: 'Review proposed site action' }).click();
    const confirmButton = page.getByRole('button', { name: 'Confirm actions' });
    await expect(confirmButton).toBeVisible({ timeout: 15_000 });
    await confirmButton.click();

    const receipt = page.getByTestId('action-receipt');
    await expect(receipt).toBeVisible({ timeout: 30_000 });
    const text = (await receipt.textContent()) ?? '';
    expect(text).toContain('check_eligibility');
    expect(text).toContain('succeeded');
    expect(text).toMatch(/eligible|ineligible|needs-manual-verification/);
  });
});
