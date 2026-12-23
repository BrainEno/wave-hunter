import { expect, test } from '@playwright/test';

test.describe('OAW Synthetic Node Preview Studio & Multi-Wave Campaign Studio', () => {
  test('compiles a synthetic preview node, syncs DEPLOY.md with links.json toggle, and fails closed on invalid network ID', async ({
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
    await expect(page.getByTestId('node-studio-honesty-notice')).toContainText(
      'Synthetic interoperability preview fixture',
    );
    await expect(page.getByTestId('node-studio-checksums')).toContainText('sha256:');

    // Verify DEPLOY.md lists links.json when enabled, and omits it when toggled off
    await page.getByTestId('node-studio-tab-DEPLOY.md').click();
    await expect(page.getByTestId('node-studio-code-preview')).toContainText('links.json');

    await page.getByTestId('node-studio-include-links').uncheck();
    await expect(page.getByTestId('node-studio-tab-links.json')).toHaveCount(0);
    await expect(page.getByTestId('node-studio-code-preview')).not.toContainText('links.json');

    // Verify fail-closed error state on invalid network ID
    await page.getByTestId('node-studio-network-input').fill('INVALID-NET!');
    await expect(page.getByTestId('node-studio-error')).toBeVisible();
    await expect(page.getByTestId('node-studio-export-bundle-btn')).toHaveCount(0);

    // Restore valid network ID and verify bilingual Simplified Chinese UI
    await page.getByTestId('node-studio-network-input').fill('valid_preview_net');
    await expect(page.getByTestId('node-studio-status-badge')).toContainText('ALL CHECKS PASSED');
    await page.getByTestId('lang-toggle-zh').click();
    await expect(studio).toContainText('OAW 合成节点预览工作台');

    expect(cspViolations).toEqual([]);
  });

  test('enforces strict inputs, safe unpaid Tracker sync, simultaneous conflict blocking, and source-tab independence', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspViolations.push(msg.text());
      }
    });

    await page.goto('/');

    // Verify Synthetic Demo isolates Campaign Planner to fictional fixtures (0 real publishers)
    await page.getByTestId('catalog-source-synthetic').click();
    await page.getByTestId('tab-scheduler').click();

    const planner = page.getByTestId('campaign-planner-panel');
    await expect(planner).toBeVisible();
    await expect(page.getByTestId('campaign-demo-sandbox-notice')).toBeVisible();
    await expect(page.getByTestId('campaign-source-summary')).toContainText('0 real publishers');

    // Return to Real Catalog and verify production Campaign Planner still merges 25 curated real publishers
    await page.getByTestId('demo-sandbox-exit').click();
    await page.getByTestId('tab-scheduler').click();
    await expect(page.getByTestId('campaign-source-summary')).toContainText('25 curated real');

    // Verify invalid input shows explicit error banner and disables Wave 1 logging (no silent defaults)
    await page.getByTestId('campaign-wordcount-input').fill('');
    await expect(page.getByTestId('campaign-input-errors')).toBeVisible();
    await expect(page.getByTestId('campaign-log-wave1-btn')).toBeDisabled();

    // Restore valid inputs & select 4-state AI disclosure ('unspecified')
    await page.getByTestId('campaign-work-title').fill('The Glass Harbor');
    await page.getByTestId('campaign-wordcount-input').fill('3200');
    await page.getByTestId('campaign-budget-input').fill('15');
    await page.getByTestId('campaign-maxwave-input').fill('3');
    await page.getByTestId('campaign-ai-disclosure-select').selectOption('unspecified');
    await page.getByTestId('campaign-author-name').fill('Doro Lin');

    const wave1 = page.getByTestId('campaign-wave-1');
    await expect(wave1).toBeVisible();

    // Open Submission Packet and verify unspecified disclosure never fabricates human-only claim
    const firstPacketBtn = wave1.locator('button[data-testid^="campaign-packet-btn-"]').first();
    await expect(firstPacketBtn).toBeVisible();
    await firstPacketBtn.click();

    await expect(page.getByTestId('campaign-packet-preview')).toContainText('The Glass Harbor');
    await expect(page.getByTestId('campaign-packet-preview')).toContainText('ACTION REQUIRED');

    // Log Wave 1 as planned (unsubmitted, unpaid) and verify stored Tracker record has NO feePaidAmount or submittedAt
    await page.getByTestId('campaign-log-wave1-btn').click();
    await expect(page.getByTestId('campaign-log-banner')).toContainText('planned');

    const storedState = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wavehunter.submissionTracker.v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.state ?? parsed;
    });
    expect(storedState).not.toBeNull();
    expect(storedState.submissions.length).toBeGreaterThan(0);
    for (const sub of storedState.submissions) {
      expect(sub.status).toBe('planned');
      expect(sub.submittedAt).toBeUndefined();
      expect(sub.feePaidAmount).toBeUndefined();
      expect(sub.feePaidCurrency).toBeUndefined();
    }

    // Seed an active submitted record for the same work and uncheck simultaneousAllowed -> must block Wave 1
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('wavehunter.submissionTracker.v1');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const state = parsed.state ?? parsed;
      if (state.submissions.length > 0) {
        state.submissions[0].status = 'submitted';
        window.localStorage.setItem('wavehunter.submissionTracker.v1', JSON.stringify(parsed));
      }
    });
    await page.reload();
    await page.getByTestId('tab-scheduler').click();
    const workSelect = page.getByTestId('campaign-tracker-work-select');
    await expect(workSelect).toBeVisible();
    const firstWorkValue = await workSelect.locator('option').nth(1).getAttribute('value');
    if (firstWorkValue) {
      await workSelect.selectOption(firstWorkValue);
    }
    await page.getByTestId('campaign-simultaneous-checkbox').uncheck();
    await expect(page.getByTestId('campaign-wave1-block-banner')).toBeVisible();
    await expect(page.getByTestId('campaign-log-wave1-btn')).toBeDisabled();

    expect(cspViolations).toEqual([]);
  });
});
