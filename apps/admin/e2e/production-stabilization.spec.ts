import { test, expect } from '@playwright/test';

/**
 * Production stabilization smoke: login → brand → product → SEO paths load.
 * Set ADMIN_E2E_EMAIL + ADMIN_E2E_PASSWORD for authenticated flows.
 */
test.describe('Production stabilization smoke', () => {
  test('unauthenticated admin routes redirect or render shell', async ({ page }) => {
    for (const path of ['/brands', '/bulk-ai-seo', '/products', '/seo', '/media']) {
      await page.goto(path);
      await expect(page.locator('body')).toBeVisible({ timeout: 15_000 });
    }
  });

  test('authenticated stabilization flow', async ({ page }) => {
    const email = process.env.ADMIN_E2E_EMAIL;
    const password = process.env.ADMIN_E2E_PASSWORD;
    test.skip(!email || !password, 'Set ADMIN_E2E_EMAIL and ADMIN_E2E_PASSWORD');

    await page.goto('/login');
    await page.locator('input[type="email"], input[name="email"]').first().fill(email!);
    await page.locator('input[type="password"], input[name="password"]').first().fill(password!);
    await page.getByRole('button', { name: /sign in|log in|continue/i }).click();
    await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });

    await page.goto('/brands');
    await expect(page.getByRole('heading', { name: /brand/i }).first()).toBeVisible({ timeout: 15_000 });

    await page.goto('/products');
    await expect(page.locator('body')).toContainText(/product/i);

    await page.goto('/bulk-ai-seo');
    await expect(page.locator('body')).toContainText(/seo|bulk/i);

    await page.goto('/media');
    await expect(page.locator('body')).toBeVisible();
  });
});
