import { describe, expect, it } from 'vitest';
import { validateLinkHref } from './link-dialog';

describe('validateLinkHref', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['http://example.com', 'http://example.com'],
    ['https://example.com/blog/post?a=1#x', 'https://example.com/blog/post?a=1#x'],
    ['mailto:test@example.com', 'mailto:test@example.com'],
    ['tel:+911234567890', 'tel:+911234567890'],
    // Internal paths are kept verbatim — they must not gain a host.
    ['/collections/toys', '/collections/toys'],
    ['/blog/best-toys', '/blog/best-toys'],
    ['/products/example-product', '/products/example-product'],
  ])('accepts %s unchanged', (input, expected) => {
    expect(validateLinkHref(input)).toEqual({ ok: true, href: expected });
  });

  it.each([
    ['example.com', 'https://example.com'],
    ['www.example.com/toys', 'https://www.example.com/toys'],
  ])('upgrades the bare domain %s to https', (input, expected) => {
    expect(validateLinkHref(input)).toEqual({ ok: true, href: expected });
  });

  it('trims surrounding whitespace', () => {
    expect(validateLinkHref('  https://example.com  ')).toEqual({
      ok: true,
      href: 'https://example.com',
    });
  });

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    '  javascript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox("x")',
  ])('rejects the unsafe scheme %s', (bad) => {
    const result = validateLinkHref(bad);
    expect(result.ok).toBe(false);
  });

  it.each(['', '   ', 'not a url', 'http://'])('rejects %s with a message', (bad) => {
    const result = validateLinkHref(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeTruthy();
  });
});
