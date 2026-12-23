import { expect, test } from '@playwright/test';

test.describe('OAW Publisher Node Deploy Studio & Multi-Wave Campaign Studio', () => {
  test('compiles any real publisher into a validated Profile 0.2 node with live SHA-256 checksums and _headers', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');
    await page.getByTestId('tab-nodes').click();

    const studio = page.getByTestId('oaw-node-deploy-studio');
    await expect(studio).toBeVisible();
    await expect(page.getByTestId('node-studio-status-badge')).toContainText('ALL CHECKS PASSED');
    await expect(page.getByTestId('node-studio-checksums')).toContainText('sha256:');

    // Switch to _headers tab and verify strict CORS + nosniff
    await page.getByTestId('node-studio-tab-_headers').click();
    await expect(page.getByTestId('node-studio-code-preview')).toContainText(
      'Access-Control-Allow-Origin: *',
    );
    await expect(page.getByTestId('node-studio-code-preview')).toContainText(
      'X-Content-Type-Options: nosniff',
    );

    // Switch to Simplified Chinese and verify bilingual UI
    await page.getByTestId('lang-toggle-zh').click();
    await expect(studio).toContainText('OAW 出版物节点部署工作台');

    expect(cspViolations).toEqual([]);
  });

  test('builds a 3-wave submission campaign, generates a Submission Packet, and logs Wave 1 to Tracker', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');
    await page.getByTestId('tab-scheduler').click();

    const planner = page.getByTestId('campaign-planner-panel');
    await expect(planner).toBeVisible();

    await page.getByTestId('campaign-work-title').fill('The Glass Harbor');
    await page.getByTestId('campaign-wordcount-input').fill('3200');
    await page.getByTestId('campaign-budget-input').fill('15');
    await page.getByTestId('campaign-maxwave-input').fill('3');
    await page.getByTestId('campaign-author-name').fill('Doro Lin');

    const wave1 = page.getByTestId('campaign-wave-1');
    await expect(wave1).toBeVisible();

    // Open Submission Packet for the first Wave 1 market
    const firstPacketBtn = wave1.locator('button[data-testid^="campaign-packet-btn-"]').first();
    await expect(firstPacketBtn).toBeVisible();
    await firstPacketBtn.click();

    const packetDrawer = page.getByTestId('campaign-packet-drawer');
    await expect(packetDrawer).toBeVisible();
    await expect(page.getByTestId('campaign-packet-preview')).toContainText('The Glass Harbor');
    await expect(page.getByTestId('campaign-packet-preview')).toContainText('Pre-Flight Checklist');

    // Log Wave 1 directly into local Submission Tracker
    await page.getByTestId('campaign-log-wave1-btn').click();
    await expect(page.getByTestId('campaign-log-banner')).toContainText('Logged Wave 1');

    // Verify work & planned submissions appear in Tracker tab
    await page.getByTestId('tab-tracker').click();
    await expect(page.getByTestId('submission-tracker-panel')).toContainText('The Glass Harbor');

    expect(cspViolations).toEqual([]);
  });
});
