import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api', () => ({
  cmsApi: {
    getPolicy: vi.fn(async () => ({
      data: { title: 'Shipping Policy', content: '<p>Orders   ship\n\nin 2 days. Returns accepted.</p>' },
    })),
  },
}));

import { safeRedirectPath } from '../safe-redirect';
import { middleware } from '../../middleware';
import { cmsExcerpt } from '../../components/content/CmsPageContent';
import { generatePolicyMetadata } from '../../components/content/PolicyContent';

describe('safeRedirectPath', () => {
  it.each([
    ['/account', '/account'],
    ['/account/orders?tab=open#top', '/account/orders?tab=open#top'],
    ['/checkout', '/checkout'],
  ])('keeps the same-site path %s', (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    'javascript:alert(1)',
    'account',
    '',
  ])('refuses %j', (input) => {
    expect(safeRedirectPath(input)).toBe('/account');
  });

  it('uses the fallback for a missing value', () => {
    expect(safeRedirectPath(null)).toBe('/account');
    expect(safeRedirectPath(undefined, '/')).toBe('/');
  });
});

describe('middleware: signed-in visit to /login', () => {
  const BASE = 'https://www.khilonajunction.com';
  const visit = (redirect: string) =>
    middleware(
      new NextRequest(`${BASE}/login?redirect=${encodeURIComponent(redirect)}`, {
        headers: { cookie: 'access_token=live' },
      }),
    );

  it('does not send the shopper to another site', async () => {
    const res = await visit('https://evil.example/phish');
    expect(res.headers.get('location')).toBe(`${BASE}/account`);
  });

  it('still honours a same-site path', async () => {
    const res = await visit('/account/orders');
    expect(res.headers.get('location')).toBe(`${BASE}/account/orders`);
  });
});

describe('page descriptions keep the letter s', () => {
  it('cmsExcerpt collapses whitespace without deleting letters', () => {
    expect(cmsExcerpt({ content: '<p>Toys   and\n games</p>' })).toBe('Toys and games');
  });

  it('policy metadata description keeps every s', async () => {
    const meta = await generatePolicyMetadata('shipping', 'Shipping');
    expect(String(meta.description)).toContain('Orders ship in 2 days. Returns accepted.');
  });
});
