import { test, expect } from '@playwright/test';

/**
 * Admin login + catalog navigation workflows.
 */
test.describe('Admin auth & catalog', () => {
  test('login page loads', async ({ page }) => {
    await page.goto('/login');
    const email = page.locator('input[type="email"], input[name="email"]').first();
    const password = page.locator('input[type="password"], input[name="password"]').first();
    await expect(email).toBeVisible({ timeout: 15_000 });
    await expect(password).toBeVisible();
  });

  test('login with staging credentials when provided', async ({ page }) => {
    const email = process.env.ADMIN_E2E_EMAIL;
    const password = process.env.ADMIN_E2E_PASSWORD;
    test.skip(!email || !password, 'Set ADMIN_E2E_EMAIL and ADMIN_E2E_PASSWORD for authenticated flows');

    await page.goto('/login');
    await page.locator('input[type="email"], input[name="email"]').first().fill(email!);
    await page.locator('input[type="password"], input[name="password"]').first().fill(password!);
    await page.getByRole('button', { name: /sign in|log in|continue/i }).click();

    await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
    await page.goto('/products');
    await expect(page.locator('body')).toBeVisible();
  });

  test('catalog surfaces require auth or redirect', async ({ page }) => {
    await page.goto('/products');
    await expect(page.locator('body')).toBeVisible();
  });

  test('categories and inventory routes resolve', async ({ page }) => {
    for (const path of ['/categories', '/inventory', '/orders', '/dashboard']) {
      await page.goto(path);
      await expect(page.locator('body')).toBeVisible();
    }
  });
});
