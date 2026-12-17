import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright browser tests for the WaveHunter Open Agentic Web integration.
 *
 * Exercises the real browser (Chromium): the nsDeploy runtime is served from the
 * preview server at http://localhost:4173, the agent panel mounts, the default
 * (mock) router runs without a visitor key, and a visitor turn produces a
 * grounded answer.
 *
 * In CI, `webServer` starts `python3 -m http.server 4173 --directory dist`
 * (the build artifact downloaded by the quality job). Locally, start
 * `vite preview` on port 4173 manually before running tests; `webServer` will
 * reuse an existing server when `CI` is not set.
 *
 * Chromium on GitHub Actions runs as root and requires --no-sandbox.
 *
 * Cannot run in this development sandbox: no local browser is installed.
 */

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    headless: true,
    // Chromium on GitHub Actions runs as root and requires --no-sandbox.
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  },
  webServer: {
    command: 'python3 -m http.server 4173 --directory dist',
    port: 4173,
    timeout: 120000,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'chromium',
      use: devices['Desktop Chrome'],
    },
  ],
});
