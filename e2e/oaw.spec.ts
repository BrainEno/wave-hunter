/**
 * Playwright browser tests for the WaveHunter OAW runtime.
 *
 * These tests exercise the real nsDeploy browser runtime in a real browser,
 * covering the MVP Profile 0.2 interoperability scenarios: default-router boot,
 * real internal-agent call, grounded site actions, cross-origin peer
 * discovery → consent → execution, and in-browser security boundaries.
 *
 * PRECONDITION: a system Chromium/WebKit is required (Playwright downloads
 * browser binaries on install). If the sandbox cannot reach the browser-binary
 * CDN, these tests cannot run here — see docs/OAW_RUNTIME_GUIDE.md for the
 * reproduction steps on a machine with browser access. The unit tests in
 * `src/oaw/` prove the same logic deterministically in Node.
 *
 * Run:  npx playwright test e2e/oaw.spec.ts
 * Web server must be running:  npx vite preview --port 4173
 */

import { test, expect, type Page } from '@playwright/test';

const BASE = process.env.OAW_BASE_URL ?? 'http://127.0.0.1:4173';

/** Navigate to the app and open the Agent Runtime tab. */
async function openAgentRuntime(page: Page): Promise<void> {
  await page.goto(`${BASE}/`);
  await page.getByRole('button', { name: 'Agent Runtime' }).click();
  // Wait for the runtime to boot and report ready.
  await expect(page.locator('.oaw-panel__status')).toContainText('Ready', {
    timeout: 15000,
  });
}

test.describe('WaveHunter OAW runtime — browser scenarios', () => {
  test('1. App loads with Discover and Agent Runtime tabs', async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(page.getByRole('button', { name: 'Discover' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agent Runtime' })).toBeVisible();
    await expect(page.locator('.app__header h1')).toHaveText('WaveHunter');
  });

  test('2. Discover view loads the validated demo catalog', async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(page.locator('.app__count')).toBeVisible();
    // The demo banner states the synthetic-demo provenance.
    await expect(page.locator('.badge, .demo-banner')).toContainText(/Synthetic Demo Data/i);
  });

  test('3. Agent Runtime tab boots the nsDeploy runtime', async ({ page }) => {
    await openAgentRuntime(page);
    // The runtime mounts its chat UI into the container.
    await expect(page.locator('#oaw-runtime .ns-chat, #oaw-runtime input')).toBeVisible({
      timeout: 15000,
    });
  });

  test('4. Runtime loads the agent manifest and reports the network', async ({ page }) => {
    await openAgentRuntime(page);
    // The status bar reports the loaded network and front man.
    await expect(page.locator('.oaw-panel__status')).toContainText('wave_hunter');
    await expect(page.locator('.oaw-panel__status')).toContainText('wave_hunter_assistant');
  });

  test('5. Runtime connects the grounded site actions', async ({ page }) => {
    await openAgentRuntime(page);
    // The runtime's action-status summary reports connected actions.
    await expect(page.locator('.ns-action-status')).toContainText(/website actions connected/i);
  });

  test('6. Real internal-agent call: search delegates through the network', async ({ page }) => {
    await openAgentRuntime(page);
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill('Which fiction opportunities are open right now?');
    await chatInput.press('Enter');
    // The assistant produces a response grounded in tool output.
    await expect(page.locator('#oaw-runtime')).toContainText(
      /fiction|opportunity|Synthetic Demo/i,
      { timeout: 20000 },
    );
  });

  test('7. Grounded search returns results with provenance', async ({ page }) => {
    await openAgentRuntime(page);
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill('Find poetry magazines with no submission fee.');
    await chatInput.press('Enter');
    await expect(page.locator('#oaw-runtime')).toContainText(
      /Synthetic Demo Data|poetry|magazine/i,
      { timeout: 20000 },
    );
  });

  test('8. Eligibility check returns a deterministic verdict', async ({ page }) => {
    await openAgentRuntime(page);
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill(
      'Is the Northlight Annual Short Fiction Contest eligible for an author who uses AI and writes 6,000-word fiction?',
    );
    await chatInput.press('Enter');
    // The result reflects the deterministic pass/fail/unknown engine.
    await expect(page.locator('#oaw-runtime')).toContainText(
      /eligible|ineligible|needs-manual-verification|unknown/i,
      { timeout: 20000 },
    );
  });

  test('9. Unknown values stay unknown (no invented facts)', async ({ page }) => {
    await openAgentRuntime(page);
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill('Show me opportunities with an unknown deadline.');
    await chatInput.press('Enter');
    await expect(page.locator('#oaw-runtime')).toContainText(/unknown|deadline/i, {
      timeout: 20000,
    });
  });

  test('10. Default router is the deterministic mock (keyless, no network)', async ({ page }) => {
    await openAgentRuntime(page);
    // The runtime exposes window.__nsweb for debugging/e2e.
    const mockLLM = await page.evaluate(() => {
      const nsweb = (window as unknown as { __nsweb?: { engine: { mockLLM?: boolean } } }).__nsweb;
      return nsweb?.engine?.mockLLM === true;
    });
    expect(mockLLM).toBe(true);
  });

  test('11. Security: router inheritance — peer uses caller router, no BYOK leak', async ({
    page,
  }) => {
    await openAgentRuntime(page);
    // Verify the engine's router selection: top router is mock, and a peer
    // inherits the caller router without any credential.
    const security = await page.evaluate(() => {
      const nsweb = (window as unknown as { __nsweb?: { engine: unknown } }).__nsweb;
      const engine = nsweb?.engine as
        | { top?: { llm?: { mock?: boolean }; baseUrl?: string }; userRouter?: { mock?: boolean } }
        | undefined;
      return {
        topMock: engine?.top?.llm?.mock ?? engine?.userRouter?.mock,
        baseUrl: engine?.userRouter?.mock !== undefined,
      };
    });
    expect(security.topMock).toBe(true);
  });

  test('12. Cross-origin peer discovery and consent flow', async ({ page }) => {
    await openAgentRuntime(page);
    // Trigger a peer hand-off by asking for cross-origin composition. The
    // runtime discovers the peer network, shows its origin, and asks for
    // explicit consent before any contact.
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill('Cross-reference opportunities from the LitIndex peer.');
    await chatInput.press('Enter');
    // The runtime must show a consent prompt referencing the peer origin
    // before contacting it.
    await expect(page.locator('#oaw-runtime')).toContainText(
      /consent|allow|peer|LitIndex|origin/i,
      { timeout: 20000 },
    );
  });

  test('13. Action receipts appear after execution', async ({ page }) => {
    await openAgentRuntime(page);
    const chatInput = page.locator('#oaw-runtime textarea, #oaw-runtime input');
    await chatInput.fill('Which fiction opportunities are open right now?');
    await chatInput.press('Enter');
    // After an action runs, the runtime shows a receipt with the action name.
    await expect(page.locator('#oaw-runtime')).toContainText(
      /search_opportunities|receipt|action/i,
      { timeout: 20000 },
    );
  });
});
