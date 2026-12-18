/**
 * Playwright configuration for the real-browser interoperability suite.
 *
 * The app under test is the PRODUCTION build served by `vite preview` on
 * :4173. The suite also starts three more origins (peer :4611, LLM router
 * :4612, attacker :4613) — distinct ports are distinct origins, so every
 * cross-origin claim is exercised over real HTTP with real CORS.
 *
 * Run: `pnpm build && pnpm test:browser`
 */

import { defineConfig, devices } from '@playwright/test';
import { chromiumLaunchOptions } from './tests/browser/chromium-launch';

const launch = await chromiumLaunchOptions();

export default defineConfig({
  testDir: './tests/browser/specs',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: 1,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: launch.executablePath,
      args: [...launch.args, '--headless=new'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node tests/browser/servers/start-test-servers.mjs',
      url: 'http://localhost:4611/__requests',
      reuseExistingServer: !process.env['CI'],
      timeout: 30_000,
    },
    {
      command: 'pnpm exec vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173/',
      reuseExistingServer: !process.env['CI'],
      timeout: 30_000,
    },
  ],
});
