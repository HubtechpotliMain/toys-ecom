import { resolveDeepLink, webUrlFor } from '../routes';

const W = 'https://www.khilonajunction.com';

describe('deep link allowlist', () => {
  it('maps storefront product, category, brand, collection and explore URLs', () => {
    expect(resolveDeepLink(`${W}/products/wooden-train-set`)).toEqual({ pathname: '/products/[slug]', params: { slug: 'wooden-train-set' } });
    expect(resolveDeepLink(`${W}/product/Wooden-Train`)).toEqual({ pathname: '/products/[slug]', params: { slug: 'wooden-train' } });
    expect(resolveDeepLink(`${W}/categories/building-blocks`)).toEqual({ pathname: '/categories/[slug]', params: { slug: 'building-blocks' } });
    expect(resolveDeepLink(`${W}/categories/building-blocks/lego`)).toEqual({ pathname: '/categories/[slug]/[sub]', params: { slug: 'building-blocks', sub: 'lego' } });
    expect(resolveDeepLink(`${W}/category/legacy-slug`)).toEqual({ pathname: '/categories/[slug]', params: { slug: 'legacy-slug' } });
    expect(resolveDeepLink(`${W}/brands/lego`)).toEqual({ pathname: '/brands/[slug]', params: { slug: 'lego' } });
    expect(resolveDeepLink(`${W}/collections/best-sellers`)).toEqual({ pathname: '/collections/[slug]', params: { slug: 'best-sellers' } });
    expect(resolveDeepLink(`${W}/explore/age/3-5-years`)).toEqual({ pathname: '/explore/[type]/[slug]', params: { type: 'age', slug: '3-5-years' } });
  });

  it('maps search, cart, wishlist, orders and content pages', () => {
    expect(resolveDeepLink(`${W}/search?q=blocks`)).toEqual({ pathname: '/(tabs)/search', params: { q: 'blocks' } });
    expect(resolveDeepLink(`${W}/cart`)).toEqual({ pathname: '/(tabs)/cart' });
    expect(resolveDeepLink(`${W}/wishlist`)).toEqual({ pathname: '/account/wishlist' });
    expect(resolveDeepLink(`${W}/account/orders`)).toEqual({ pathname: '/account/orders', requiresAuth: true });
    expect(resolveDeepLink(`${W}/account/orders/3f0c2f2e-4a3b-4b6e-9d0a-1b2c3d4e5f60`)).toEqual({ pathname: '/account/orders/[id]', params: { id: '3f0c2f2e-4a3b-4b6e-9d0a-1b2c3d4e5f60' }, requiresAuth: true });
    expect(resolveDeepLink(`${W}/pages/about`)).toEqual({ pathname: '/pages/[slug]', params: { slug: 'about' } });
    expect(resolveDeepLink(`${W}/policies/privacy-policy`)).toEqual({ pathname: '/policies/[slug]', params: { slug: 'privacy-policy' } });
  });

  it('refuses checkout, auth, API, foreign hosts, and malformed ids', () => {
    expect(resolveDeepLink(`${W}/checkout`)).toBeNull();
    expect(resolveDeepLink(`${W}/checkout/callback?order_id=x`)).toBeNull();
    expect(resolveDeepLink(`${W}/auth/magic?token=abc`)).toBeNull();
    expect(resolveDeepLink(`${W}/api/proxy/orders`)).toBeNull();
    expect(resolveDeepLink('https://evil.example/products/x')).toBeNull();
    expect(resolveDeepLink('http://www.khilonajunction.com/products/x')).toBeNull();
    expect(resolveDeepLink(`${W}/account/orders/not-a-uuid`)).toBeNull();
    expect(resolveDeepLink(`${W}/products/<script>`)).toBeNull();
    expect(resolveDeepLink('not a url')).toBeNull();
  });

  it('accepts the custom scheme with the same allowlist', () => {
    expect(resolveDeepLink('khilonajunction://products/wooden-train')).toEqual({ pathname: '/products/[slug]', params: { slug: 'wooden-train' } });
    expect(resolveDeepLink('khilonajunction://checkout')).toBeNull();
  });

  it('builds canonical share URLs', () => {
    expect(webUrlFor('product', 'abc')).toBe(`${W}/products/abc`);
    expect(webUrlFor('category', 'a', 'b')).toBe(`${W}/categories/a/b`);
  });
});
