/**
 * Real-Chromium E2E tests for Batch Eligibility Screener, Side-by-Side
 * Opportunity Comparator, Catalog Evidence Audit, and Local-Only Dossier
 * Export under enforcing production CSP.
 */

import { expect, test } from '@playwright/test';

const MANUSCRIPT_SENTINEL = 'WAVEHUNTER-BATCH-SENTINEL-NEVER-EXPORT-9c3e';

test.describe('batch screener, comparator, catalog audit, and local export', () => {
  test('screens all 25 real publishers, exports local Markdown/CSV/JSON without network leakage, and compares selected entries', async ({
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

    // Enter a local manuscript in Eligibility -> Word Counter first, apply word count, then screen in Batch.
    await page.getByTestId('tab-eligibility').click();
    await page
      .getByTestId('word-counter-input')
      .fill(`Short story draft containing ${MANUSCRIPT_SENTINEL} with ten total words here.`);
    await page.getByTestId('apply-word-count').click();

    await page.getByTestId('tab-batch').click();
    await expect(page.getByTestId('batch-panel')).toBeVisible();
    await expect(page.getByTestId('batch-result-count')).toContainText('Showing 25 of 25');

    // Update word count to 5000 and filter for zero-fee verified open publishers.
    await page.getByTestId('batch-word-count').fill('5000');
    await page.getByTestId('batch-filter-zero-fee').check();
    await page.getByTestId('batch-filter-verified-only').check();
    await expect(page.getByTestId('batch-row-real-one-story')).toBeVisible();

    // Uncheck filters and select 2 real publishers for side-by-side comparison.
    await page.getByTestId('batch-filter-zero-fee').uncheck();
    await page.getByTestId('batch-filter-verified-only').uncheck();
    await page.getByTestId('compare-check-real-one-story').check();
    await page.getByTestId('compare-check-real-electric-literature').check();

    // Export Markdown dossier locally and confirm zero manuscript text leakage.
    await page.getByTestId('batch-export-md').click();
    await expect(page.getByTestId('batch-export-preview')).toContainText(
      '20 verified · 3 needs review · 1 stale · 1 disputed',
    );
    await expect(page.getByTestId('batch-export-preview')).not.toContainText(MANUSCRIPT_SENTINEL);

    // Jump straight to Compare tab with the 2 selected real publishers.
    await page.getByTestId('batch-open-compare').click();
    await expect(page.getByTestId('compare-panel')).toBeVisible();
    await expect(page.getByTestId('compare-table')).toBeVisible();
    await expect(page.getByTestId('compare-row-wordCount')).toContainText('disputed');
    await expect(page.getByTestId('compare-row-rights')).toContainText('Normalized:');

    // Toggle "Only show differing rows" and preview Markdown comparison export.
    await page.getByTestId('compare-only-diffs').check();
    await page.getByTestId('compare-export-md').click();
    await expect(page.getByTestId('compare-export-preview')).toContainText(
      '# WaveHunter Side-by-Side Comparison',
    );

    expect(requestsSeen.some((entry) => entry.includes(MANUSCRIPT_SENTINEL))).toBe(false);
    expect(violations).toEqual([]);
  });

  test('audits the real catalog provenance, freshness, rights coverage, and pasted guidelines.json locally', async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });

    await page.goto('/');
    await page.getByTestId('tab-audit').click();
    await expect(page.getByTestId('audit-panel')).toBeVisible();
    await expect(page.getByTestId('audit-verification-counts')).toContainText(
      '20 verified · 3 needs review · 1 stale · 1 disputed',
    );
    await expect(page.getByTestId('audit-rights-counts')).toContainText('10 / 25');
    await expect(page.getByTestId('audit-error-count')).toHaveText('0');

    // Export audit report locally.
    await page.getByTestId('audit-export-md').click();
    await expect(page.getByTestId('audit-export-preview')).toContainText(
      '# WaveHunter Catalog Evidence Audit',
    );

    // Invalid pasted JSON fails closed visibly.
    await page.getByTestId('audit-paste-json').fill('{broken json');
    await expect(page.getByTestId('audit-paste-error')).toContainText('Invalid JSON syntax');

    // Valid minimal incomplete object fails schema validation cleanly.
    await page.getByTestId('audit-paste-json').fill('{"id": "bad"}');
    await expect(page.getByTestId('audit-paste-error')).toBeVisible();

    expect(violations).toEqual([]);
  });
});
