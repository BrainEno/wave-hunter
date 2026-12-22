import { expect, test } from '@playwright/test';

test.describe('Writer Suite: Submission Tracker, Rights Analyzer, Pre-Flight & Conformance', () => {
  test('registers works, logs submissions, persists locally, and verifies zero manuscript leakage', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('tab-tracker').click();
    await expect(page.getByTestId('submission-tracker-panel')).toBeVisible();

    // Register a metadata-only work
    await page.getByTestId('tracker-work-title').fill('Glass Harbor');
    await page.getByTestId('tracker-work-words').fill('3200');
    await page.getByTestId('tracker-add-work-btn').click();
    await expect(page.getByTestId('tracker-work-list')).toContainText('Glass Harbor');

    // Log a submission against the first catalog opportunity
    await page.getByTestId('tracker-sub-fee').fill('3');
    await page.getByTestId('tracker-add-sub-btn').click();
    await expect(page.getByTestId('tracker-sub-table')).toContainText('Glass Harbor');
    await expect(page.getByTestId('tracker-metric-total')).toHaveText('1');
    await expect(page.getByTestId('tracker-fee-ledger')).toContainText('USD 3.00');

    // Wave replacement queue should suggest conflict-free next markets
    await expect(page.getByTestId('tracker-wave-replacement-card')).toBeVisible();
    await expect(page.getByTestId('tracker-replacement-list')).toBeVisible();

    // Reload and verify localStorage persistence without manuscript text
    await page.reload();
    await page.getByTestId('tab-tracker').click();
    await expect(page.getByTestId('tracker-work-list')).toContainText('Glass Harbor');
    await expect(page.getByTestId('tracker-metric-total')).toHaveText('1');

    const storageDump = await page.evaluate(() =>
      window.localStorage.getItem('wavehunter.submissionTracker.v1'),
    );
    expect(storageDump).not.toBeNull();
    expect(storageDump).not.toContain('manuscriptText');
  });

  test('scans pasted contract clauses offline and inspects the catalog rights comparison matrix', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('tab-rights').click();
    await expect(page.getByTestId('rights-analyzer-panel')).toBeVisible();
    await expect(page.getByTestId('rights-matrix-table')).toBeVisible();

    // Test offline clause scanner with both a red flag and a green flag
    await page
      .getByTestId('rights-clause-input')
      .fill(
        'Author grants all rights in perpetuity as work-for-hire, and also retains First North American Serial Rights with reversion upon publication.',
      );
    await expect(page.getByTestId('rights-scanner-results')).toBeVisible();
    await expect(page.getByTestId('rights-red-all_rights_or_wfh')).toBeVisible();
    await expect(page.getByTestId('rights-green-reversion_on_publication')).toBeVisible();

    // Clear scanner
    await page.getByTestId('rights-clause-clear').click();
    await expect(page.getByTestId('rights-scanner-empty')).toBeVisible();
  });

  test('runs pre-flight gate, blind-reading leak detector, top fit markets, and English letter builder', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('tab-preflight').click();
    await expect(page.getByTestId('submission-preflight-panel')).toBeVisible();
    await expect(page.getByTestId('preflight-report')).toBeVisible();
    await expect(page.getByTestId('top-fit-markets-list')).toBeVisible();

    // Blind-reading identity leak check
    await page.getByTestId('blind-author-name').fill('Lin Wei');
    await page.getByTestId('blind-author-email').fill('lin.wei@example.com');
    await page
      .getByTestId('blind-excerpt-input')
      .fill('Glass Harbor\nBy Lin Wei\nlin.wei@example.com\n\nRain over the harbor.');
    await expect(page.getByTestId('blind-safe-badge')).toContainText('IDENTITY LEAK');

    // Scrub identity -> safe
    await page.getByTestId('blind-excerpt-input').fill('Glass Harbor\n\nRain over the harbor.');
    await expect(page.getByTestId('blind-safe-badge')).toContainText('BLIND-READING SAFE');

    // English literary correspondence builder
    await page.getByTestId('letter-author-name').fill('Lin Wei');
    await expect(page.getByTestId('letter-subject-output')).toContainText('Submission:');
    await expect(page.getByTestId('letter-body-output')).toHaveValue(/Lin Wei/);

    await page.getByTestId('letter-kind-select').selectOption('withdrawal_notice');
    await expect(page.getByTestId('letter-subject-output')).toContainText('Withdrawal:');

    await page.getByTestId('letter-kind-select').selectOption('status_query');
    await expect(page.getByTestId('letter-subject-output')).toContainText('Status Query:');

    await page.getByTestId('letter-kind-select').selectOption('rights_clarification');
    await expect(page.getByTestId('letter-subject-output')).toContainText('Rights Clarification:');
  });

  test('runs Profile 0.2 Conformance Self-Audit and switches all new tabs to Simplified Chinese', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('tab-conformance').click();
    await expect(page.getByTestId('conformance-panel')).toBeVisible();
    await expect(page.getByTestId('conformance-checks-table')).toBeVisible();
    await expect(page.getByTestId('conformance-check-privacy.manuscript_isolation')).toContainText(
      'PASS',
    );
    await expect(page.getByTestId('conformance-check-i18n.dictionary_parity')).toContainText(
      'PASS',
    );

    // Switch language to Simplified Chinese
    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.getByTestId('tab-tracker')).toContainText('投稿追踪');
    await expect(page.getByTestId('tab-rights')).toContainText('版权分析');
    await expect(page.getByTestId('tab-preflight')).toContainText('发前自检与英文信函');
    await expect(page.getByTestId('tab-conformance')).toContainText('合规自检');
    await expect(page.getByTestId('conformance-panel')).toContainText(
      'Open Agentic Web Profile 0.2 合规与隐私自检面板',
    );
  });
});
