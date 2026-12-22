/**
 * Real-browser end-to-end writer workflow across multiple independently hosted
 * publisher origins:
 *  - Briarwood Speculative Quarterly (:4614) evaluated against a speculative
 *    short-story profile (3,200 words, max fee $10, simultaneous allowed),
 *    demonstrating explicit pass/fail rules with source provenance and internal
 *    `publisher_evidence_normalizer` delegation.
 *  - Copper Harbor Poetry Review (:4615), demonstrating conservative `unknown`
 *    handling when a publisher omits fee/deadline details.
 */
import { expect, test } from '@playwright/test';
import {
  BRIARWOOD_NETWORK_URL,
  BRIARWOOD_ORIGIN,
  COPPER_HARBOR_NETWORK_URL,
  COPPER_HARBOR_ORIGIN,
  installTestModelSetup,
  loadRuntime,
  peerRequests,
  resetNodeRequests,
  runPeerFlow,
  setRouterMode,
} from '../support';

test.describe('multi-node writer interoperability workflow', () => {
  test.beforeEach(async ({ page, request }) => {
    installTestModelSetup(page);
    await setRouterMode('normal', request);
    await resetNodeRequests(request, BRIARWOOD_ORIGIN);
    await resetNodeRequests(request, COPPER_HARBOR_ORIGIN);
  });

  test('runs the speculative-fiction short story workflow against Briarwood (:4614) and explains pass/fail rules with evidence', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);

    // Expand and enable the writer workflow profile for a 3,200-word speculative story.
    const workflow = page.getByTestId('writer-workflow');
    await expect(workflow).toBeVisible();
    await workflow.locator('summary').click();
    await page.getByTestId('use-writer-profile').check();
    await page.getByTestId('writer-genre').selectOption('speculative');
    await page.getByTestId('writer-word-count').fill('3200');
    await page.getByTestId('writer-max-fee').fill('10');
    await page.getByTestId('writer-simultaneous').check();

    await runPeerFlow(page, 'allow-once', BRIARWOOD_NETWORK_URL);

    // Verify real cross-origin HTTP requests reached Briarwood's distinct origin.
    const requests = await peerRequests(request, BRIARWOOD_ORIGIN);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/briarwood_speculative.network.json')).toBe(
      true,
    );
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(true);

    // Verify the structured deterministic eligibility breakdown in the UI.
    const report = page.getByTestId('peer-structured-report');
    await expect(report).toBeVisible();
    const reportText = await report.textContent();
    expect(reportText).toContain('Briarwood Speculative Quarterly');
    expect(reportText).toContain('ineligible');
    expect(reportText).toContain(BRIARWOOD_ORIGIN);
    expect(reportText).toContain('Normalized via internal publisher_evidence_normalizer');
    expect(reportText).toContain('fee-budget');
    expect(reportText).toContain('simultaneous-submissions');
    expect(reportText).toContain('https://briarwood.invalid/guidelines');

    await expect(report.locator('li[data-rule-status="fail"]')).toHaveCount(2);
    expect(await report.locator('li[data-rule-status="pass"]').count()).toBeGreaterThanOrEqual(4);
  });

  test('loads Copper Harbor (:4615) and preserves unknown rules conservatively without inventing values', async ({
    page,
    request,
  }) => {
    await loadRuntime(page);
    await runPeerFlow(page, 'allow-once', COPPER_HARBOR_NETWORK_URL);

    const requests = await peerRequests(request, COPPER_HARBOR_ORIGIN);
    expect(requests.some((entry) => entry.path === '/agent-manifest.json')).toBe(true);
    expect(requests.some((entry) => entry.path === '/copper_harbor_poetry.network.json')).toBe(
      true,
    );
    expect(requests.some((entry) => entry.path === '/guidelines.json')).toBe(true);

    const report = page.getByTestId('peer-structured-report');
    await expect(report).toBeVisible();
    const reportText = await report.textContent();
    expect(reportText).toContain('Copper Harbor Poetry Review');
    expect(reportText).toContain(COPPER_HARBOR_ORIGIN);
    expect(await report.locator('li[data-rule-status="unknown"]').count()).toBeGreaterThanOrEqual(
      1,
    );
  });
});
