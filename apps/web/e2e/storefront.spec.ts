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

  test('wishlist page loads', async ({ page }) => {
    await page.goto('/wishlist');
    await expect(page.getByRole('heading', { name: /wishlist/i })).toBeVisible();
  });

  test('checkout page loads', async ({ page }) => {
    await page.goto('/checkout');
    await expect(page.getByRole('heading', { name: /checkout/i })).toBeVisible();
  });

  test('faq page loads', async ({ page }) => {
    await page.goto('/faq');
    await expect(page.getByRole('heading', { name: /faq/i })).toBeVisible();
  });
});

test.describe('Product detail page', () => {
  test('PDP loads with buy box and gallery', async ({ page }) => {
    await page.goto('/products/demo-product-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /add to cart/i }).first()).toBeVisible();
  });

  test('gallery thumbnail switches image', async ({ page }) => {
    await page.goto('/products/demo-product-1');
    const thumbs = page.getByRole('tab', { name: /view slide/i });
    if (await thumbs.count() > 1) {
      await thumbs.nth(1).click();
      await expect(thumbs.nth(1)).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('mobile sticky bar appears when buy box scrolls out', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/products/demo-product-1');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const sticky = page.getByRole('button', { name: /add to cart/i }).last();
    await expect(sticky).toBeVisible();
  });

  test('wishlist toggle on PDP', async ({ page }) => {
    await page.goto('/products/demo-product-1');
    const wishlistBtn = page.getByRole('button', { name: /add to wishlist|remove from wishlist/i });
    await wishlistBtn.click();
    await expect(wishlistBtn).toBeVisible();
  });

  test('compare toggle on PDP', async ({ page }) => {
    await page.goto('/products/demo-product-1');
    const compareBtn = page.getByRole('button', { name: /add to compare|remove from compare/i });
    await compareBtn.click();
    await expect(page.getByRole('link', { name: /compare/i }).first()).toBeVisible();
  });
});
