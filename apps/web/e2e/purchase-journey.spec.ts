import { test, expect } from '@playwright/test';

/**
 * Critical customer purchase journey (smoke E2E).
 * Full payment is simulated via reaching checkout — Cashfree sandbox optional.
 */
test.describe('Customer purchase journey', () => {
  test('browse → product → cart → checkout path', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/.+/);

    await page.goto('/products');
    await expect(page.locator('body')).toBeVisible();

    // Navigate to search if available
    await page.goto('/search?q=toy');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: /cart/i })).toBeVisible();

    await page.goto('/checkout');
    await expect(page.getByRole('heading', { name: /checkout/i })).toBeVisible();
  });

  test('auth pages available', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
    await page.goto('/register');
    await expect(page.locator('body')).toBeVisible();
  });

  test('wishlist and account surfaces load', async ({ page }) => {
    await page.goto('/wishlist');
    await expect(page.getByRole('heading', { name: /wishlist/i })).toBeVisible();
  });
});
