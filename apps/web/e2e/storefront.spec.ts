import { test, expect } from '@playwright/test';

test.describe('Storefront', () => {
  test('homepage loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Toy E-Com/i);
  });

  test('products page loads', async ({ page }) => {
    await page.goto('/products');
    await expect(page.getByRole('heading', { name: /products/i })).toBeVisible();
  });

  test('login page loads', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
  });

  test('cart page loads', async ({ page }) => {
    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: /cart/i })).toBeVisible();
  });

  test('faq page loads', async ({ page }) => {
    await page.goto('/faq');
    await expect(page.getByRole('heading', { name: /faq/i })).toBeVisible();
  });
});
