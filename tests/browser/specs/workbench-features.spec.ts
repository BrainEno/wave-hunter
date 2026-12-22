/**
 * Real-Chromium E2E coverage for the WaveHunter workbench UI:
 *   1. Strictly local manuscript word counter (unique sentinel never enters
 *      any HTTP request URL/body, localStorage, or sessionStorage).
 *   2. Deterministic eligibility checker rendering structured pass/fail/unknown
 *      rules and excerpts directly from code.
 *   3. Conservative submission scheduler with budget meter & exclusion reasons.
 *   4. Static publisher-node generator with live contract verification across
 *      all three fictional presets — all under the enforcing production CSP.
 */

import { expect, test } from '@playwright/test';

const MANUSCRIPT_SENTINEL = 'WAVEHUNTER-PRIVATE-SENTINEL-DO-NOT-TRANSMIT-7f4c';

test.describe('workbench features under enforcing CSP', () => {
  test('computes word count locally without leaking manuscript text to network or storage', async ({
    page,
  }) => {
    const violations: string[] = [];
    const requestsSeen: string[] = [];

    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });
    page.on('request', (request) => {
      requestsSeen.push(`${request.url()} ${request.postData() ?? ''}`);
    });

    await page.goto('/');
    await page.getByTestId('tab-eligibility').click();

    const sampleText = `Opening sentence with ${MANUSCRIPT_SENTINEL} here.\n\nSecond paragraph has four words.`;
    await page.getByTestId('word-counter-input').fill(sampleText);

    await expect(page.getByTestId('stat-words')).toHaveText('10');
    await expect(page.getByTestId('stat-lines')).toHaveText('2');
    await expect(page.getByTestId('stat-paragraphs')).toHaveText('2');

    await page.getByTestId('apply-word-count').click();
    await expect(page.getByTestId('word-count-applied')).toContainText('10 words');
    await expect(page.getByTestId('eligibility-word-count')).toHaveValue('10');

    // Minimum word count for Lantern Grove is 500, so 10 words must deterministically fail.
    await expect(page.getByTestId('rule-minimum-words')).toContainText('fail');
    await expect(page.getByTestId('eligibility-decision')).toContainText('Ineligible');

    // Verify zero leakage into network requests or browser storage.
    expect(requestsSeen.some((entry) => entry.includes(MANUSCRIPT_SENTINEL))).toBe(false);
    const leakedInStorage = await page.evaluate((sentinel) => {
      const checkStore = (store: Storage): boolean => {
        for (let i = 0; i < store.length; i += 1) {
          const key = store.key(i);
          if (
            key !== null &&
            (key.includes(sentinel) || (store.getItem(key) ?? '').includes(sentinel))
          ) {
            return true;
          }
        }
        return false;
      };
      return checkStore(window.localStorage) || checkStore(window.sessionStorage);
    }, MANUSCRIPT_SENTINEL);
    expect(leakedInStorage).toBe(false);

    // Clearing the textarea resets all local stats immediately.
    await page.getByTestId('clear-manuscript').click();
    await expect(page.getByTestId('stat-words')).toHaveText('0');
    expect(violations).toEqual([]);
  });

  test('renders structured pass/fail/unknown rules and evidence excerpts', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('tab-eligibility').click();

    // Default fixture: Lantern Grove with 2,000-word fiction sample passes all checked rules.
    await expect(page.getByTestId('eligibility-decision')).toContainText('Eligible');
    await expect(page.getByTestId('rule-fee-budget')).toContainText('pass');
    await expect(page.getByTestId('rule-fee-budget')).toContainText('SYNTHETIC TEST FIXTURE ONLY');

    // Switch to Briarwood with $10 max fee, simultaneous allowed, AI used, exclusive rights conflict.
    await page
      .getByTestId('eligibility-opportunity-select')
      .selectOption('briarwood-speculative-demo');
    await page.getByTestId('eligibility-ai-use').selectOption('used');
    await page.getByTestId('eligibility-rights').fill('exclusive-first-serial');

    await expect(page.getByTestId('eligibility-decision')).toContainText('Ineligible');
    await expect(page.getByTestId('rule-fee-budget')).toContainText('fail');
    await expect(page.getByTestId('rule-simultaneous-submissions')).toContainText('fail');
    await expect(page.getByTestId('rule-ai-policy')).toContainText('fail');
    await expect(page.getByTestId('rule-rights-conflict')).toContainText('fail');
  });

  test('schedules opportunities conservatively with budget meter and exclusion reasons', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('tab-scheduler').click();

    await expect(page.getByTestId('scheduler-output')).toBeVisible();
    await expect(page.getByTestId('schedule-list')).toContainText('Briarwood');
    await expect(page.getByTestId('schedule-list')).toContainText('Lantern Grove');
    await expect(page.getByTestId('unscheduled-list')).toContainText('Copper Harbor');
    await expect(page.getByTestId('scheduler-budget-used')).toContainText('USD 15.00');

    // Lowering the budget below Briarwood's $15 fee conservatively excludes it.
    await page.getByTestId('scheduler-budget').fill('10');
    await expect(page.getByTestId('unscheduled-list')).toContainText('Briarwood');
    await expect(page.getByTestId('scheduler-budget-used')).toContainText('USD 0.00');
  });

  test('generates and contract-checks all three fictional publisher nodes with zero CSP errors', async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });

    await page.goto('/');
    await page.getByTestId('tab-nodes').click();

    for (const slug of ['lantern-grove', 'copper-harbor', 'briarwood']) {
      await page.getByTestId(`node-preset-${slug}`).click();
      await expect(page.getByTestId('node-output')).toBeVisible();
      const checksText = await page.getByTestId('node-checks').textContent();
      expect(checksText).not.toContain('fail');
      expect(checksText).toContain('Deterministic regeneration from guidelines.json');
    }

    await page.getByRole('tab', { name: 'briarwood_speculative.network.json' }).click();
    await expect(page.getByTestId('node-artifact-preview')).toContainText(
      'Briarwood Speculative Quarterly',
    );
    await page.getByRole('tab', { name: 'links.json' }).click();
    await expect(page.getByTestId('node-artifact-preview')).toContainText('nsdeploy-link/v1');

    expect(violations).toEqual([]);
  });

  test('loads the curated real-publisher catalog by default and keeps synthetic fixtures separated', async ({
    page,
  }) => {
    await page.goto('/');

    // Default view is the real publisher catalog (25 opportunities), strictly separated from synthetic demos.
    await expect(page.getByTestId('real-catalog-banner')).toBeVisible();
    await expect(page.getByTestId('real-catalog-banner')).toContainText(
      '25 Real Publisher Opportunities',
    );
    await expect(page.getByTestId('real-catalog-status-counts')).toContainText(
      '20 verified · 3 needs review · 1 stale · 1 disputed',
    );
    await expect(page.getByTestId('synthetic-demo-banner')).toHaveCount(0);
    await expect(page.getByTestId('catalog-result-count')).toContainText('25 opportunities');
    await expect(page.getByTestId('opportunity-card-real-one-story')).toBeVisible();

    // Open a real publisher detail and jump straight to Eligibility.
    await page.getByTestId('opportunity-card-real-one-story').click();
    await expect(page.getByRole('button', { name: 'Check eligibility' })).toBeVisible();
    await page.getByRole('button', { name: 'Check eligibility' }).click();
    await expect(page.getByTestId('eligibility-word-count')).toHaveValue('2000');
    // One Story minimum is 3,000 words, so 2,000 words fails minimum-words; 5,000 words passes word/fee/AI rules
    // while conservatively remaining Needs manual verification because One Story closes on a cap (unknown deadline).
    await expect(page.getByTestId('rule-minimum-words')).toContainText('fail');
    await page.getByTestId('eligibility-word-count').fill('5000');
    await expect(page.getByTestId('rule-minimum-words')).toContainText('pass');
    await expect(page.getByTestId('rule-maximum-words')).toContainText('pass');
    await expect(page.getByTestId('rule-fee-budget')).toContainText('pass');
    await expect(page.getByTestId('eligibility-decision')).toContainText(
      'Needs manual verification',
    );

    // Switch back to Discovery and toggle to Synthetic Demo Fixtures — never mixed with real entries.
    await page.getByTestId('tab-discovery').click();
    await page.getByTestId('catalog-source-synthetic').click();
    await expect(page.getByTestId('synthetic-demo-banner')).toBeVisible();
    await expect(page.getByTestId('real-catalog-banner')).toHaveCount(0);
    await expect(page.getByTestId('catalog-result-count')).toContainText('8 opportunities');
    await expect(page.getByTestId('opportunity-card-real-one-story')).toHaveCount(0);
  });
});
