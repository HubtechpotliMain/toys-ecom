import { test, expect } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Visual regression — baselines under e2e/visual.spec.ts-snapshots/
 * Update: pnpm --filter @repo/web test:e2e:update-snapshots
 * @visual
 */
const snapDir = join(process.cwd(), 'e2e', 'visual.spec.ts-snapshots');
const hasBaselines =
  existsSync(snapDir) && readdirSync(snapDir).some((f) => f.endsWith('.png'));

test.describe('Visual regression @visual', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(() => {
    test.skip(
      !hasBaselines,
      'No PNG baselines committed — run: WEB_URL=... pnpm --filter @repo/web test:e2e:update-snapshots',
    );
  });

  const desktopPages: Array<{ name: string; path: string }> = [
    { name: 'homepage', path: '/' },
    { name: 'products', path: '/products' },
    { name: 'cart', path: '/cart' },
    { name: 'login', path: '/login' },
    { name: 'checkout', path: '/checkout' },
  ];

  for (const p of desktopPages) {
    test(`${p.name} desktop screenshot`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(p.path, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.waitForTimeout(300);
      await expect(page).toHaveScreenshot(`${p.name}-desktop.png`, {
        fullPage: true,
        maxDiffPixelRatio: 0.05,
        animations: 'disabled',
      });
    });
  }

  test('homepage mobile screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('homepage-mobile.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.08,
      animations: 'disabled',
    });
  });
});
