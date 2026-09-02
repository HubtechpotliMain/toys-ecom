import { describe, expect, it } from 'vitest';
import { resolveSiteChromeLinkHref } from '@repo/types';

describe('resolveSiteChromeLinkHref', () => {
  it('resolves policy resource references to current slug path', () => {
    const href = resolveSiteChromeLinkHref(
      { label: 'Privacy', destinationType: 'policy', resourceId: 'pol-1' },
      { policy: (id) => (id === 'pol-1' ? '/policies/privacy-policy' : null) },
    );
    expect(href).toBe('/policies/privacy-policy');
  });

  it('falls back to href for legacy external links', () => {
    const href = resolveSiteChromeLinkHref(
      { label: 'Shop', href: '/products' },
      {},
    );
    expect(href).toBe('/products');
  });

  it('uses href fallback when resource cannot be resolved', () => {
    const href = resolveSiteChromeLinkHref(
      { label: 'Privacy', destinationType: 'policy', resourceId: 'missing', href: '/policies/fallback' },
      { policy: () => null },
    );
    expect(href).toBe('/policies/fallback');
  });
});
