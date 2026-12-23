import { expect, test } from '@playwright/test';

test.describe('Atelier Press Design System & Editorial Studio UI', () => {
  test('switches themes (paper -> ink -> sepia), persists across reload, and produces zero CSP violations', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.text().includes('Content Security Policy')) {
        cspViolations.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(page.getByTestId('studio-masthead')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');

    // Switch to Nocturne Ink
    await page.getByTestId('theme-toggle-ink').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');

    // Switch to Archival Sepia
    await page.getByTestId('theme-toggle-sepia').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');

    // Reload and verify localStorage persistence
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');

    const storedPrefs = await page.evaluate(() =>
      window.localStorage.getItem('wavehunter.designPrefs.v1'),
    );
    expect(storedPrefs).not.toBeNull();
    expect(storedPrefs).toContain('"theme":"sepia"');

    expect(cspViolations).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('toggles density, expands Editorial Cadence Heatmap, and verifies Design System Showcase WCAG & Token Export', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');

    // Toggle compact density
    await page.getByTestId('density-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');

    // Expand Editorial Visual Atlas & Cadence Heatmap inside Overview Strip
    await expect(page.getByTestId('studio-overview-strip')).toBeVisible();
    await page.getByTestId('overview-atlas-toggle').click();
    await expect(page.getByTestId('editorial-visual-atlas')).toBeVisible();
    await expect(page.getByTestId('atlas-deadline-heatmap')).toBeVisible();
    await expect(page.getByTestId('atlas-design-audit-summary')).toContainText('PASS');

    // Open Design System Showcase Drawer
    await page.getByTestId('design-system-trigger').click();
    await expect(page.getByTestId('design-system-drawer')).toBeVisible();
    await expect(page.getByTestId('ds-contrast-status')).toBeVisible();
    await expect(page.getByTestId('ds-contrast-table')).toContainText(':1');

    // Export W3C DTCG JSON and CSS variables previews
    await page.getByTestId('ds-export-json-btn').click();
    await expect(page.getByTestId('ds-export-preview')).toContainText(
      'wavehunter-atelier-tokens/v1',
    );
    await page.getByTestId('ds-export-css-btn').click();
    await expect(page.getByTestId('ds-export-preview')).toContainText(':root[data-theme=');
    await page.getByTestId('ds-export-wcag-btn').click();
    await expect(page.getByTestId('ds-export-preview')).toContainText('WCAG');
  });

  test('opens Command Palette, searches for a workspace tab, and jumps cleanly', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('command-palette-trigger').click();
    await expect(page.getByTestId('command-palette')).toBeVisible();

    const searchInput = page.getByTestId('command-palette-input');
    await searchInput.fill('Rights');
    await expect(page.getByTestId('command-palette')).toContainText(/Rights/i);

    await searchInput.press('Enter');
    await expect(page.getByTestId('command-palette')).toHaveCount(0);
    await expect(page.getByTestId('rights-analyzer-panel')).toBeVisible();
  });

  test('switches Discovery Multi-View (Split -> Magazine -> Table) and applies Quick Filter chips', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('discovery-view-toolbar')).toBeVisible();

    // Switch to Magazine Grid View
    await page.getByTestId('view-mode-grid').click();
    await expect(page.getByTestId('magazine-grid-view')).toBeVisible();

    // Switch to High-Density Table View
    await page.getByTestId('view-mode-table').click();
    await expect(page.getByTestId('catalog-quick-table-view')).toBeVisible();

    // Apply Fee-Free Open quick filter chip
    await page.getByTestId('quick-filter-fee_free_open').click();
    await expect(page.getByTestId('catalog-quick-table-view')).toBeVisible();

    // Sort by Publisher A-Z
    await page.getByTestId('discovery-sort-select').selectOption('publisher_az');

    // Return to Split View
    await page.getByTestId('view-mode-split').click();
    await expect(page.getByTestId('discovery-view-toolbar')).toBeVisible();
  });

  test('renders bilingual ZH-CN Atelier Press shell, editorial glossary, and keyboard shortcuts modal', async ({
    page,
  }) => {
    await page.goto('/');

    // Switch locale to Simplified Chinese
    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    // Open Design System Showcase Drawer and verify Chinese glossary & WCAG section
    await page.getByTestId('design-system-trigger').click();
    await expect(page.getByTestId('design-system-drawer')).toBeVisible();
    await expect(page.getByTestId('ds-glossary-section')).toContainText('双语文学出版术语表');
    await expect(page.getByTestId('glossary-item-fnasr')).toContainText('北美首次连载/发表权');

    // Close drawer via Escape
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('design-system-drawer')).toHaveCount(0);

    // Open Keyboard Shortcuts modal and close cleanly
    await page.getByTestId('shortcuts-trigger').click();
    await expect(page.getByTestId('shortcuts-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcuts-modal')).toHaveCount(0);
  });

  test('navigates from Magazine Grid View card directly into Split View detail inspection', async ({
    page,
  }) => {
    await page.goto('/');

    // Switch to Magazine Grid View
    await page.getByTestId('view-mode-grid').click();
    await expect(page.getByTestId('magazine-grid-view')).toBeVisible();

    // Click the first magazine folio card's inspect button
    const firstCard = page.locator('[data-testid^="magazine-card-"]').first();
    await expect(firstCard).toBeVisible();
    await firstCard.locator('button').first().click();

    // Verify detail panel is visible in Split View
    await expect(page.getByTestId('discovery-view-toolbar')).toBeVisible();
    await expect(page.getByTestId('detail-title')).toBeVisible();
  });
});
