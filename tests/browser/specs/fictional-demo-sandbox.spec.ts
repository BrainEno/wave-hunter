import { expect, test } from '@playwright/test';

const REAL_PUBLISHER_SENTINELS = [
  'Uncanny Magazine',
  'Apex Book Company',
  'Ploughshares',
  'The Kenyon Review',
  'Poetry Foundation',
  'SmokeLong Quarterly',
];

test.describe('Isolated Fictional-Only End-to-End Submission Demo Sandbox', () => {
  test('runs full fictional writer journey (Discovery -> Eligibility -> Campaign -> Packet -> Demo Tracker -> Reload -> Reset) with zero real-catalog leakage', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');

    // 1. Seed a real work in production Real Tracker first so we can prove isolation
    await page.getByTestId('tab-tracker').click();
    await page.getByTestId('tracker-work-title').fill('My Real Production Manuscript');
    await page.getByTestId('tracker-work-words').fill('4200');
    await page.getByTestId('tracker-add-work-btn').click();
    await expect(page.getByTestId('submission-tracker-panel')).toContainText(
      'My Real Production Manuscript',
    );

    // 2. Switch to Synthetic Demo -> Fictional Demo Sandbox activates
    await page.getByTestId('tab-discovery').click();
    await page.getByTestId('catalog-source-synthetic').click();
    await expect(page.getByTestId('fictional-demo-sandbox-banner')).toBeVisible();
    await expect(page.getByTestId('demo-sandbox-pill')).toContainText('FICTIONAL DEMO SANDBOX');

    // Verify 0 real publishers visible in Discovery
    const discoveryText = await page.locator('main').innerText();
    for (const realName of REAL_PUBLISHER_SENTINELS) {
      expect(discoveryText).not.toContain(realName);
    }

    // 3. Reload page -> Demo Sandbox persists cleanly without leaking real publishers
    await page.reload();
    await expect(page.getByTestId('fictional-demo-sandbox-banner')).toBeVisible();

    // 4. Step 2: Eligibility & Local Word Count (zero real publishers)
    await page.getByTestId('demo-step-eligibility').click();
    await expect(page.getByTestId('word-counter-panel')).toBeVisible();
    await page
      .getByTestId('word-counter-input')
      .fill('Fictional sample draft text that never leaves the browser.');
    await page.getByTestId('apply-word-count').click();
    const eligibilityText = await page.locator('main').innerText();
    for (const realName of REAL_PUBLISHER_SENTINELS) {
      expect(eligibilityText).not.toContain(realName);
    }

    // 5. Step 4: Campaign Planner & Scheduler in Fictional Demo Sandbox (0 real publishers)
    await page.getByTestId('demo-step-scheduler').click();
    await expect(page.getByTestId('campaign-demo-sandbox-notice')).toBeVisible();
    await expect(page.getByTestId('campaign-source-summary')).toContainText('0 real publishers');
    const schedulerTabText = await page.locator('main').innerText();
    for (const realName of REAL_PUBLISHER_SENTINELS) {
      expect(schedulerTabText).not.toContain(realName);
    }

    // Generate a fictional Submission Packet and verify synthetic provenance notice
    const packetBtn = page.locator('[data-testid^="campaign-packet-btn-"]').first();
    if (await packetBtn.isVisible()) {
      await packetBtn.click();
      await expect(page.getByTestId('campaign-packet-preview')).toContainText(
        '[SYNTHETIC DEMO — FICTIONAL]',
      );
    }

    // Log Wave 1 into Isolated Demo Tracker
    const logBtn = page.getByTestId('campaign-log-wave1-btn');
    if (await logBtn.isVisible()) {
      await logBtn.click();
    }

    // 6. Step 5: Isolated Demo Tracker shows banner & zero real production works
    await page.getByTestId('demo-step-tracker').click();
    await expect(page.getByTestId('demo-tracker-banner')).toBeVisible();
    const demoTrackerText = await page.getByTestId('submission-tracker-panel').innerText();
    expect(demoTrackerText).not.toContain('My Real Production Manuscript');
    expect(demoTrackerText).toContain('The Lantern Keeper of Glass Harbor');

    // 7. Reset Demo State & verify real Tracker is 100% untouched after exiting sandbox
    await page.getByTestId('demo-sandbox-reset').click();
    await page.getByTestId('demo-sandbox-exit').click();
    await expect(page.getByTestId('fictional-demo-sandbox-banner')).toHaveCount(0);

    await page.getByTestId('tab-tracker').click();
    await expect(page.getByTestId('demo-tracker-banner')).toHaveCount(0);
    await expect(page.getByTestId('submission-tracker-panel')).toContainText(
      'My Real Production Manuscript',
    );
    await expect(page.getByTestId('submission-tracker-panel')).not.toContainText(
      'The Lantern Keeper of Glass Harbor',
    );

    expect(cspViolations).toEqual([]);
  });
});
