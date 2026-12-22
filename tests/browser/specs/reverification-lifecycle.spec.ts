/**
 * Real-Chromium E2E tests for Catalog Freshness Lifecycle, Field-Level
 * Evidence Reverification Workbench, Safe Update Proposal export/import,
 * local-only excerpt privacy (zero external network leakage), and shared
 * Author Profile visibility between Batch Screener and Comparator.
 */

import { expect, test } from '@playwright/test';

const EXCERPT_SENTINEL = 'REVERIFY-EXCERPT-LOCAL-ONLY-7a2b';

test.describe('catalog freshness lifecycle, field-level reverification, and shared author profile', () => {
  test('re-verifies a single field locally, rejects invalid inputs, generates & validates Update Proposal JSON without sending pasted excerpts over the network', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    const requestsSeen: string[] = [];

    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) cspViolations.push(message.text());
    });
    page.on('request', (request) => {
      requestsSeen.push(`${request.url()} ${request.postData() ?? ''}`);
    });

    await page.goto('/');
    await page.getByTestId('tab-audit').click();
    await expect(page.getByTestId('audit-panel')).toBeVisible();

    // Filter to records needing reverification and open a needs_review real publisher.
    await page.getByTestId('audit-filter-needs-reverification').check();
    await expect(page.getByTestId('audit-row-real-shoreline-of-infinity')).toBeVisible();
    await page.getByTestId('audit-reverify-real-shoreline-of-infinity').click();

    await expect(page.getByTestId('reverification-workbench')).toBeVisible();
    await expect(page.getByTestId('reverify-record-stage')).toContainText('Needs Reverification');
    await expect(page.getByTestId('reverify-original-url')).toBeVisible();

    // Open field-level editor for `fee` only.
    await page.getByTestId('reverify-edit-fee').click();
    await expect(page.getByTestId('reverify-field-editor')).toBeVisible();
    // Unconfirmed draft must display Reverification Draft, never Reverified.
    await expect(page.getByTestId('reverify-record-stage')).toContainText('Reverification Draft');

    // Non-HTTPS URL + empty excerpt + future timestamp must fail validation.
    await page.getByTestId('reverify-url-fee').fill('http://insecure.example.com/submit');
    await page.getByTestId('reverify-excerpt-fee').fill('');
    await page.getByTestId('reverify-time-fee').fill('2099-01-01T00:00:00Z');
    await page.getByTestId('reverify-reason-fee').fill('Testing invalid inputs');
    await page.getByTestId('reverify-confirm-fee').check();

    await expect(page.getByTestId('reverify-field-errors')).toContainText('HTTPS');
    await expect(page.getByTestId('reverify-field-errors')).toContainText('excerpt');
    await expect(page.getByTestId('reverify-field-errors')).toContainText('future');

    // Now supply valid HTTPS URL, field-relevant excerpt with local sentinel, and past/current timestamp.
    await page
      .getByTestId('reverify-url-fee')
      .fill('https://www.shorelineofinfinity.com/submissions/');
    await page
      .getByTestId('reverify-excerpt-fee')
      .fill(`There is no fee to submit to Shoreline of Infinity (${EXCERPT_SENTINEL}).`);
    await page.getByTestId('reverify-time-fee').fill('2026-12-20T12:00:00Z');
    await page
      .getByTestId('reverify-reason-fee')
      .fill('Manually confirmed zero reading fee on official submissions page.');

    await expect(page.getByTestId('reverify-field-valid')).toBeVisible();

    // Generate Safe Catalog Update Proposal JSON.
    await page.getByTestId('reverify-generate-proposal').click();
    await expect(page.getByTestId('reverify-proposal-output')).toBeVisible();

    const proposalJson = await page.getByTestId('reverify-proposal-json').textContent();
    expect(proposalJson).toBeTruthy();
    expect(proposalJson).toContain('"appliedToStaticCatalog": false');
    expect(proposalJson).toContain('"claimField": "fee"');
    expect(proposalJson).toContain(EXCERPT_SENTINEL);

    // Core Engine Preview: unrelated rules remain unknown while static catalog is untouched.
    await expect(page.getByTestId('reverify-preview-rule-maximum-words')).toContainText('unknown');
    await expect(page.getByTestId('reverify-preview-rule-submission-window')).toContainText(
      'unknown',
    );

    // Round-trip import & validate the generated proposal JSON locally.
    await page.getByTestId('reverify-import-json').fill(proposalJson ?? '');
    await expect(page.getByTestId('reverify-import-success')).toContainText(
      '1 confirmed field change',
    );

    // Tampered proposal (appliedToStaticCatalog: true) must be rejected.
    const tampered = (proposalJson ?? '').replace(
      '"appliedToStaticCatalog": false',
      '"appliedToStaticCatalog": true',
    );
    await page.getByTestId('reverify-import-json').fill(tampered);
    await expect(page.getByTestId('reverify-import-error')).toContainText('appliedToStaticCatalog');

    // Strict privacy check: pasted excerpt sentinel must NEVER appear in any network request.
    expect(requestsSeen.some((req) => req.includes(EXCERPT_SENTINEL))).toBe(false);
    expect(cspViolations).toEqual([]);
  });

  test('shares Author Profile state between Batch Screener and Comparator with zero hidden defaults', async ({
    page,
  }) => {
    await page.goto('/');

    // Update author profile in Batch Screener.
    await page.getByTestId('tab-batch').click();
    await page.getByTestId('batch-genre').selectOption('poetry');
    await page.getByTestId('batch-max-fee').fill('0');
    await page.getByTestId('batch-word-count').fill('1200');

    // Select 2 publishers and open Compare.
    await page.getByTestId('compare-check-real-one-story').check();
    await page.getByTestId('compare-check-real-electric-literature').check();
    await page.getByTestId('batch-open-compare').click();

    await expect(page.getByTestId('compare-author-profile')).toBeVisible();
    await expect(page.getByTestId('compare-author-profile')).toContainText('poetry');
    await expect(page.getByTestId('compare-author-profile')).toContainText('USD 0.00');
    await expect(page.getByTestId('compare-author-profile')).toContainText('1,200 words');
  });
});
