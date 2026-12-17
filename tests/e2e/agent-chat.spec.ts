/**
 * Browser tests for the WaveHunter agent chat (nsDeploy runtime integration).
 *
 * These run against a real browser (Chromium via Playwright) in CI. They cannot
 * run in this development sandbox because no local browser is installed.
 *
 * Coverage (Priority A / D / F / G):
 * - the agent panel mounts and the runtime engine is exposed for e2e
 * - the default router works without a visitor key (mock LLM badge)
 * - a visitor turn produces a grounded answer from the runtime
 * - the Clearwater Press peer on a second HTTPS origin is configured in the agent graph
 */

import { test, expect } from '@playwright/test';

async function waitForRuntime(page: Parameters<typeof test>[0]['page']) {
  await expect(page.locator('#wh-agent')).toBeAttached();
  // The runtime mounts asynchronously: wait until __nsweb.engine is exposed.
  await page.waitForFunction(() => {
    const w = window as Record<string, unknown>;
    return !!(w as { __nsweb?: { engine: unknown; trace: unknown } }).__nsweb
      ?.engine;
  }, { timeout: 30000 });
}

test('agent panel mounts and exposes the nsDeploy engine', async ({ page }) => {
  await page.goto('/');
  await waitForRuntime(page);

  const nsweb = await page.evaluate(() => {
    const w = window as { __nsweb?: { engine: unknown; trace: unknown } };
    return w.__nsweb;
  });
  expect(nsweb).toBeTruthy();
  expect((nsweb as { engine: unknown; trace: unknown }).engine).toBeTruthy();
  expect((nsweb as { engine: unknown; trace: unknown }).trace).toBeTruthy();
});

test('default router works without a visitor key (mock LLM)', async ({ page }) => {
  await page.goto('/');
  await waitForRuntime(page);

  // With no API key, the default route is the deterministic mock router.
  const mockBadge = page.locator('.ns-llmbadge.mock');
  await expect(mockBadge).toBeVisible();
  await expect(mockBadge).toContainText('MOCK LLM');
});

test('a visitor turn produces a grounded answer', async ({ page }) => {
  await page.goto('/');
  await waitForRuntime(page);

  const input = page.locator('#ns-input');
  const send = page.locator('#ns-send');
  const messages = page.locator('.ns-msgs .ns-msg.bot');

  const before = await messages.count();
  await input.fill('Find fiction magazines open for submission.');
  await send.click();

  // The mock agent runs a tool and summarizes grounded tool output.
  await expect(page.locator('.ns-msgs .ns-msg.bot')).toHaveCount(before + 1);
  const last = page.locator('.ns-msgs .ns-msg.bot').last();
  await expect(last).not.toBeEmpty();
  await expect(last).toContainText('Based on the tools I consulted');
});

test('consent hook is wired before any peer contact', async ({ page }) => {
  await page.goto('/');
  await waitForRuntime(page);

  // Priority E: the runtime must gate any peer-origin contact behind visitor
  // consent. The onConsent hook must be a function (set by mountApp) before
  // the assistant can contact a second origin.
  const hasConsentHook = await page.evaluate(() => {
    const w = window as {
      __nsweb?: { engine: { onConsent?: unknown } };
    };
    return typeof w.__nsweb?.engine?.onConsent === 'function';
  });
  expect(hasConsentHook).toBe(true);
});

test('peer network on a second HTTPS origin is configured', async ({ page }) => {
  await page.goto('/');
  await waitForRuntime(page);

  // The Clearwater Press peer is published on raw.githubusercontent.com, a
  // genuinely different HTTPS origin from this site. It appears in the agent
  // graph as a remote (partner) node — no pre-consent contact is made.
  await expect(
    page.locator('.ns-anode').filter({ hasText: 'raw.githubusercontent.com' })
  ).toBeVisible();
});
