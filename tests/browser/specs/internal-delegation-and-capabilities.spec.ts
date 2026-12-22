/**
 * Real-browser verification of:
 *  1. Genuine internal two-agent delegation through the vendored nsDeploy
 *     runtime (`wave_hunter_assistant` -> `publisher_evidence_normalizer`).
 *  2. Deterministic capability execution (`check_eligibility`) registered with
 *     the official nsDeploy runtime and gated through CRUSE action confirmation.
 */
import { expect, test } from '@playwright/test';
import {
  BRIARWOOD_NETWORK_URL,
  installTestModelSetup,
  loadRuntime,
  routerRequests,
  runPeerFlow,
  setRouterMode,
} from '../support';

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

  test('fails closed when coordinator skips publisher_evidence_normalizer during peer workflow', async ({
    page,
    request,
  }) => {
    await setRouterMode('skip-normalizer', request);
    await loadRuntime(page);
    await page.getByTestId('evaluation-as-of').fill('2026-12-20T00:00:00.000Z');
    await runPeerFlow(page, 'allow-once', BRIARWOOD_NETWORK_URL);

    await expect(page.getByTestId('peer-structured-report')).toHaveCount(0);
    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toContain('Internal evidence normalizer failed validation');
  });

  test('fails closed when publisher_evidence_normalizer returns malformed JSON', async ({
    page,
    request,
  }) => {
    await setRouterMode('malformed-normalizer', request);
    await loadRuntime(page);
    await page.getByTestId('evaluation-as-of').fill('2026-12-20T00:00:00.000Z');
    await runPeerFlow(page, 'allow-once', BRIARWOOD_NETWORK_URL);

    await expect(page.getByTestId('peer-structured-report')).toHaveCount(0);
    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toContain('Internal evidence normalizer failed validation');
  });

  test('fails closed when publisher_evidence_normalizer modifies sourceUrl provenance', async ({
    page,
    request,
  }) => {
    await setRouterMode('corrupt-normalizer', request);
    await loadRuntime(page);
    await page.getByTestId('evaluation-as-of').fill('2026-12-20T00:00:00.000Z');
    await runPeerFlow(page, 'allow-once', BRIARWOOD_NETWORK_URL);

    await expect(page.getByTestId('peer-structured-report')).toHaveCount(0);
    const result = (await page.getByTestId('peer-result').textContent()) ?? '';
    expect(result).toContain('Normalized evidence failed lossless verification');
  });
});
