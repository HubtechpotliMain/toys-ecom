import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * WCAG AA accessibility scans via axe-core.
 * @a11y
 */
const pages = [
  { path: '/', name: 'homepage' },
  { path: '/products', name: 'products' },
  { path: '/cart', name: 'cart' },
  { path: '/login', name: 'login' },
  { path: '/checkout', name: 'checkout' },
  { path: '/wishlist', name: 'wishlist' },
  { path: '/faq', name: 'faq' },
];

test.describe('Accessibility WCAG AA @a11y', () => {
  for (const p of pages) {
    test(`${p.name} (${p.path}) has no critical/serious axe violations`, async ({ page }) => {
      await page.goto(p.path, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => undefined);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .disableRules(['region'])
        .analyze();

      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );

      if (blocking.length) {
        const summary = blocking
          .map((v) => `${v.id} [${v.impact}]: ${v.help} (${v.nodes.length} nodes)`)
          .join('\n');
        throw new Error(`Axe WCAG AA failures on ${p.path}:\n${summary}`);
      }

      await page.keyboard.press('Tab');
      const tag = await page.evaluate(() => document.activeElement?.tagName ?? '');
      expect(['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'BODY', 'HTML', 'DIV', 'SPAN']).toContain(
        tag,
      );
    });
  }

  test('homepage has document title and lang', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/.+/);
    const lang = await page.locator('html').getAttribute('lang');
    expect(lang).toBeTruthy();
  });
});
