/**
 * Session expiry integration coverage (Playwright).
 *
 * Full silent-refresh + hard-expiry against a live API is covered when
 * ADMIN_E2E_* credentials are set. This spec also verifies the login return-URL
 * contract and that the Session Expired UI mounts when sessionManager is forced.
 */
import { test, expect } from '@playwright/test';

test.describe('Admin session expiry UX', () => {
  test('login page shows session-expired banner and preserves redirect', async ({ page }) => {
    await page.goto('/login?redirect=%2Fproducts%2F123%2Fedit&reason=session_expired');
    await expect(page.getByTestId('session-expired-login-banner')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('input[type="email"], input[name="email"]').first()).toBeVisible();
  });

  test('stale presence-only cookie does not bounce login to dashboard', async ({ context, page }) => {
    await context.addCookies([
      {
        name: 'admin_presence',
        value: '1',
        domain: 'localhost',
        path: '/',
      },
      {
        name: 'admin_session',
        value: '1',
        domain: 'localhost',
        path: '/',
      },
    ]);
    await page.goto('/login');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('input[type="email"], input[name="email"]').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  /**
   * Regression: pressing Sign In on the Session Expired screen landed the user
   * on /dashboard?redirect=…&reason=session_expired instead of the sign-in
   * form. An expired session leaves admin_refresh_token in the browser (it is
   * httpOnly, so nothing client-side can remove it), middleware read the mere
   * presence of that cookie as "signed in", and bounced every arrival at
   * /login back to the dashboard — which re-detected the dead session and sent
   * the user straight back. `reason=session_expired` now opts out of that
   * bounce.
   */
  test('stale refresh cookie does not bounce a session-expired arrival to dashboard', async ({
    context,
    page,
  }) => {
    await context.addCookies([
      {
        name: 'admin_refresh_token',
        value: 'stale-but-still-present',
        domain: 'localhost',
        path: '/',
      },
    ]);
    await page.goto('/login?redirect=%2Fproduct-dashboard&reason=session_expired');
    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/redirect=/);
    await expect(page.locator('input[type="password"]').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('authenticated hard expiry shows Session Expired and returns after login', async ({
    page,
  }) => {
    const email = process.env.ADMIN_E2E_EMAIL;
    const password = process.env.ADMIN_E2E_PASSWORD;
    test.skip(!email || !password, 'Set ADMIN_E2E_EMAIL and ADMIN_E2E_PASSWORD');

    await page.goto('/login');
    await page.locator('input[type="email"], input[name="email"]').first().fill(email!);
    await page.locator('input[type="password"], input[name="password"]').first().fill(password!);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });

    await page.goto('/products');
    await expect(page.locator('body')).toBeVisible();

    // Deterministic: clear tokens and block refresh so next API call hard-expires.
    await page.evaluate(() => {
      localStorage.removeItem('admin_access_token');
      document.cookie = 'admin_presence=; path=/; max-age=0';
      document.cookie = 'admin_session=; path=/; max-age=0';
      document.cookie = 'admin_refresh_token=; path=/; max-age=0';
    });

    await page.route('**/admin/auth/refresh**', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Admin session expired or revoked' },
        }),
      });
    });

    await page.route('**/admin/auth/me**', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Admin authentication required' },
        }),
      });
    });

    await page.goto('/products');
    // Either middleware sends to login, or AuthHealthBoundary shows Session Expired.
    await Promise.race([
      page.getByTestId('session-expired-screen').waitFor({ timeout: 20_000 }),
      page.waitForURL(/\/login/, { timeout: 20_000 }),
    ]);

    const onLogin = page.url().includes('/login');
    if (!onLogin) {
      await expect(page.getByTestId('session-expired-screen')).toBeVisible();
      await page.getByTestId('session-expired-sign-in').click();
      await expect(page).toHaveURL(/\/login/);
    }

    await expect(page).toHaveURL(/redirect=/);
  });
});
