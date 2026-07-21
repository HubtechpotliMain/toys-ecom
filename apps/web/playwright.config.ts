import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;
const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'e2e-results.json' }]]
    : 'html',
  timeout: 60_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.05,
      animations: 'disabled',
    },
  },
  use: {
    baseURL: webUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: isCI ? 'retain-on-failure' : 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'] },
      testMatch: /visual\.spec\.ts|a11y\.spec\.ts/,
    },
  ],
  // Shard via CLI: playwright test --shard=1/4
  webServer:
    isCI && process.env.WEB_URL
      ? undefined
      : isCI
        ? undefined
        : {
            command: 'pnpm --filter @repo/web dev',
            url: 'http://localhost:3000',
            reuseExistingServer: true,
            timeout: 120_000,
          },
});
