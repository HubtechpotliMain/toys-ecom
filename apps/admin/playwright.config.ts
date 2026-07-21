import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;
const adminUrl = process.env.ADMIN_URL ?? 'http://localhost:3002';

/**
 * Admin E2E — login + catalog workflows.
 * Credentials via ADMIN_E2E_EMAIL / ADMIN_E2E_PASSWORD (staging secrets).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'html',
  timeout: 90_000,
  use: {
    baseURL: adminUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer:
    isCI && process.env.ADMIN_URL
      ? undefined
      : isCI
        ? undefined
        : {
            command: 'pnpm --filter @toy-ecom/admin dev',
            url: 'http://localhost:3002',
            reuseExistingServer: true,
            timeout: 120_000,
          },
});
