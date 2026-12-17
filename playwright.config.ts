import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for WaveHunter OAW browser tests.
 *
 * The web server (vite preview) must be running before `pnpm test:e2e`.
 * Browser binaries are downloaded by `npx playwright install`; if the
 * sandbox cannot reach the browser-binary CDN, the e2e suite cannot run
 * there — see docs/OAW_RUNTIME_GUIDE.md for reproduction on a machine with
 * browser access.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.OAW_BASE_URL ?? 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm preview --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
