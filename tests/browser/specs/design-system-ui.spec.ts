import { expect, test } from '@playwright/test';

test.describe('WaveHunter Swiss Studio Shell & Embedded Runtime Localization', () => {
  test('switches Swiss Light and Dark themes, persists across reload, and removes legacy clutter', async ({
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

    // Legacy cluttered controls should be absent from the streamlined Swiss masthead
    await expect(page.getByTestId('design-system-trigger')).toHaveCount(0);
    await expect(page.getByTestId('density-toggle')).toHaveCount(0);
    await expect(page.getByTestId('shortcuts-trigger')).toHaveCount(0);
    await expect(page.getByTestId('theme-toggle-sepia')).toHaveCount(0);

    // Switch to Swiss Dark
    await page.getByTestId('theme-toggle-ink').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');

    // Reload and verify localStorage persistence
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');

    const storedPrefs = await page.evaluate(() =>
      window.localStorage.getItem('wavehunter.designPrefs.v1'),
    );
    expect(storedPrefs).not.toBeNull();
    expect(storedPrefs).toContain('"theme":"ink"');

    // Switch back to Swiss Light
    await page.getByTestId('theme-toggle-paper').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');

    expect(cspViolations).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('localizes the embedded nsDeploy runtime widget in Simplified Chinese and restores English cleanly', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.text().includes('Content Security Policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');
    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByTestId('theme-toggle-paper')).toContainText('浅色');
    await expect(page.getByTestId('theme-toggle-ink')).toContainText('深色');

    // Expand the embedded official nsDeploy runtime workbench
    await page.locator('.agent-workbench__toggle').click();
    const runtimeHost = page.locator('.agent-workbench__runtime');
    await expect(runtimeHost).toBeVisible();
    await expect(runtimeHost.locator('.ns-app')).toBeVisible({ timeout: 15000 });

    // Verify embedded nsDeploy chrome is localized to Simplified Chinese
    await expect(runtimeHost).toContainText('正在为你工作的智能体');
    await expect(runtimeHost).toContainText('AI 模型设置');
    await expect(runtimeHost).toContainText('保存并启动');
    await expect(runtimeHost).toContainText('开发者追踪');

    // Assert strict zero-overlap geometry: runtime container fully wraps .ns-app and never overlaps .agent-workbench__body
    const boxes = await page.evaluate(() => {
      const runtime = document.querySelector('.agent-workbench__runtime')?.getBoundingClientRect();
      const nsApp = document
        .querySelector('.agent-workbench__runtime .ns-app')
        ?.getBoundingClientRect();
      const nsMain = document
        .querySelector('.agent-workbench__runtime .ns-main')
        ?.getBoundingClientRect();
      const nsChat = document
        .querySelector('.agent-workbench__runtime .ns-chat')
        ?.getBoundingClientRect();
      const body = document.querySelector('.agent-workbench__body')?.getBoundingClientRect();
      return { runtime, nsApp, nsMain, nsChat, body };
    });
    expect(boxes.runtime).toBeDefined();
    expect(boxes.nsApp).toBeDefined();
    expect(boxes.nsMain).toBeDefined();
    expect(boxes.nsChat).toBeDefined();
    expect(boxes.body).toBeDefined();
    expect(boxes.nsApp!.bottom).toBeLessThanOrEqual(boxes.runtime!.bottom + 2);
    expect(boxes.runtime!.bottom).toBeLessThanOrEqual(boxes.body!.top + 1);
    expect(boxes.nsChat!.width).toBeGreaterThanOrEqual(boxes.nsMain!.width - 4);

    // Switch back to English and verify lossless restoration
    await page.getByTestId('lang-toggle-en').click();
    await expect(runtimeHost).toContainText('Agents working for you');
    await expect(runtimeHost).toContainText('AI model settings');
    await expect(runtimeHost).toContainText('Save and start');

    expect(cspViolations).toEqual([]);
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
