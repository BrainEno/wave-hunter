import { expect, test } from '@playwright/test';

const MOBILE_VIEWPORTS = [
  { name: '390x844', width: 390, height: 844 },
  { name: '375x812', width: 375, height: 812 },
] as const;

test.describe('Swiss Grid Mobile Responsiveness & Bilingual Agent Workbench', () => {
  for (const vp of MOBILE_VIEWPORTS) {
    test(`renders zero horizontal overflow, full-width titles, and contained badges on mobile ${vp.name} in ZH-CN and EN`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.locator('.card').first()).toBeVisible();

      for (const locale of ['zh-CN', 'en'] as const) {
        const langBtn =
          locale === 'zh-CN'
            ? page.getByTestId('lang-toggle-zh')
            : page.getByTestId('lang-toggle-en');
        await langBtn.click();
        await expect(page.locator('html')).toHaveAttribute('lang', locale);

        // Verify zero horizontal page overflow
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Page scrollWidth (${overflow.scrollWidth}) exceeded viewport (${overflow.innerWidth}) at ${vp.name} (${locale})`,
        ).toBeLessThanOrEqual(overflow.innerWidth + 1);

        // Verify every OpportunityCard title has generous width (>= 60% of card) and zero badges overflow the card
        const cardMetrics = await page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll<HTMLElement>('.card')).slice(0, 6);
          return cards.map((card) => {
            const cardRect = card.getBoundingClientRect();
            const title = card.querySelector<HTMLElement>('.card__title');
            const titleRect = title?.getBoundingClientRect();
            const badges = Array.from(card.querySelectorAll<HTMLElement>('.badge'));
            const overflowingBadges = badges
              .map((b) => ({
                text: b.textContent?.trim() ?? '',
                left: b.getBoundingClientRect().left,
                right: b.getBoundingClientRect().right,
              }))
              .filter((b) => b.right > cardRect.right + 1 || b.left < cardRect.left - 1);
            return {
              cardWidth: cardRect.width,
              titleWidth: titleRect?.width ?? 0,
              titleText: title?.textContent?.trim() ?? '',
              overflowingBadges,
            };
          });
        });

        expect(cardMetrics.length).toBeGreaterThan(0);
        for (const metric of cardMetrics) {
          expect(
            metric.overflowingBadges,
            `Badges overflowed card "${metric.titleText}" at ${vp.name} (${locale})`,
          ).toEqual([]);
          expect(
            metric.titleWidth / metric.cardWidth,
            `Title "${metric.titleText}" was squeezed (${metric.titleWidth}/${metric.cardWidth}) at ${vp.name} (${locale})`,
          ).toBeGreaterThanOrEqual(0.6);
        }
      }
    });
  }

  test('localizes Browser Agent Demo into Simplified Chinese and adapts cleanly to Swiss Light and Dark themes', async ({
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
    const workbench = page.getByTestId('agent-workbench');
    await expect(workbench).toBeVisible();
    await expect(workbench.getByRole('heading', { name: 'Browser agent demo' })).toBeVisible();

    // Expand and wait for official nsDeploy runtime in EN
    await workbench.getByRole('button', { name: 'Load official nsDeploy runtime' }).click();
    await expect(workbench.getByText('Official nsDeploy runtime loaded')).toBeVisible({
      timeout: 20_000,
    });
    await expect(workbench.getByText('Local runtime actions')).toBeVisible();
    await expect(workbench.getByText('Security audit log')).toBeVisible();

    // Switch to Simplified Chinese and verify full workbench localization
    await page.getByTestId('lang-toggle-zh').click();
    await expect(workbench.getByRole('heading', { name: '浏览器智能体控制台' })).toBeVisible();
    await expect(workbench.getByRole('button', { name: '收起智能体控制台' })).toBeVisible();
    await expect(workbench.getByText('官方 nsDeploy 运行时已就绪')).toBeVisible();
    await expect(workbench.getByText('本地运行时操作')).toBeVisible();
    await expect(workbench.getByText('跨域对等节点核验')).toBeVisible();
    await expect(workbench.getByText('已生效对等授权')).toBeVisible();
    await expect(workbench.getByText('安全审计日志')).toBeVisible();

    // Switch to Swiss Dark (`ink`) and verify theme token adoption on AgentWorkbench
    await page.getByTestId('theme-toggle-ink').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');
    const darkBg = await workbench.evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(darkBg).toBe('rgb(23, 23, 25)');

    // Switch back to Swiss Light (`paper`)
    await page.getByTestId('theme-toggle-paper').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
    const lightBg = await workbench.evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(lightBg).toBe('rgb(255, 255, 255)');

    expect(cspViolations).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
