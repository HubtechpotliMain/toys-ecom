import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake catalogue behind a mock that enforces the real API's contract:
// `limit` above 100 is a 400 (apps/api pagination.dto `@Max(100)`), not a clamp.
const TOTAL = 341;
const products = Array.from({ length: TOTAL }, (_, i) => ({
  slug: `toy-${i}`,
  name: `Toy ${i}`,
  updatedAt: '2026-10-01T00:00:00.000Z',
  thumbnailUrl: `https://cdn.example/toy-${i}.webp`,
  inStock: true,
  pricing: { sellingPrice: '499.00', mrp: '599.00', currency: 'INR' },
  brand: { name: 'Generic', slug: 'generic' },
  category: { name: 'Toys', slug: 'toys' },
  barcode: null,
  mpn: null,
  ageMin: null,
  ageMax: null,
}));

const getProducts = vi.fn(async ({ page, limit }: { page: number; limit: number }) => {
  if (limit > 100) throw new Error('400 limit must not be greater than 100');
  return { success: true, data: products.slice((page - 1) * limit, page * limit), meta: { total: TOTAL } };
});

const getProduct = vi.fn(async (slug: string) => {
  if (slug === 'toy-1') throw new Error('detail down');
  return { data: { product: { general: { description: `<p>Real   description of ${slug}.</p>` } } } };
});

vi.mock('@/lib/api', () => ({
  catalogApi: {
    getProducts: (filters: { page: number; limit: number }) => getProducts(filters),
    getGoogleProductTaxonomy: async () => ({ data: {} }),
    getProduct: (slug: string) => getProduct(slug),
  },
  cmsApi: {
    getPolicies: async () => ({ data: [{ slug: 'privacy-policy', updatedAt: null }] }),
    getPages: async () => ({
      data: [
        { slug: 'privacy', pageType: 'policy', updatedAt: null },
        { slug: 'rakhi-sale-premium-toys', pageType: 'landing', updatedAt: null },
      ],
    }),
  },
  discoveryApi: {},
}));

beforeEach(() => {
  getProducts.mockClear();
});

describe('product sitemap pagination', () => {
  it('lists every product without exceeding the API page-size cap', async () => {
    const { productsSegment, API_MAX_PAGE_SIZE } = await import('../seo/sitemap');
    const urls = await productsSegment(0);
    expect(urls).toHaveLength(TOTAL);
    for (const [args] of getProducts.mock.calls) expect(args.limit).toBeLessThanOrEqual(API_MAX_PAGE_SIZE);
  });

  it('throws at runtime instead of publishing an empty sitemap when the API fails', async () => {
    const { productsSegment } = await import('../seo/sitemap');
    getProducts.mockRejectedValueOnce(new Error('API down'));
    await expect(productsSegment(0)).rejects.toThrow('API down');
  });
});

describe('pages sitemap', () => {
  it('lists /policies/* but not the policy-type CMS stubs that duplicate them', async () => {
    const { buildSegment } = await import('../seo/sitemap');
    const paths = ((await buildSegment('pages')) ?? []).map((u) => new URL(u.loc).pathname);
    expect(paths).toContain('/policies/privacy-policy');
    expect(paths).toContain('/pages/rakhi-sale-premium-toys');
    expect(paths).not.toContain('/pages/privacy');
  });
});

describe('Google Merchant feed pagination', () => {
  it('fails instead of truncating when the catalogue outgrows the page cap', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    const fullPage = products.slice(0, 100);
    getProducts.mockImplementation(async () => ({ success: true, data: fullPage, meta: { total: 99_999 } }));
    try {
      await expect(GET()).rejects.toThrow(/exceeded 50 pages/);
    } finally {
      getProducts.mockImplementation(async ({ page, limit }) => {
        if (limit > 100) throw new Error('400 limit must not be greater than 100');
        return { success: true, data: products.slice((page - 1) * limit, page * limit), meta: { total: TOTAL } };
      });
    }
  });

  it('emits one item per product', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    const xml = await (await GET()).text();
    expect(xml.match(/<item>/g)).toHaveLength(TOTAL);
  });

  it('declares identifier_exists=no for products without GTIN or MPN, branded or not', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    const unbranded = { ...products[0]!, slug: 'no-brand', brand: { name: '', slug: '' } };
    getProducts.mockResolvedValueOnce({ success: true, data: [unbranded], meta: { total: 1 } });
    const xml = await (await GET()).text();
    expect(xml).toContain('<g:identifier_exists>no</g:identifier_exists>');
    expect(xml).not.toContain('<g:brand>');
  });

  it('fails rather than serving a partial feed that would delist products', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    getProducts.mockResolvedValueOnce({ success: true, data: products.slice(0, 100), meta: { total: TOTAL } });
    getProducts.mockRejectedValueOnce(new Error('API down'));
    await expect(GET()).rejects.toThrow('API down');
  });

  it('uses the real product description and tidies title whitespace', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    getProducts.mockResolvedValueOnce({
      success: true,
      data: [{ ...products[0]!, slug: 'toy-0', name: 'Cards   – 55 PCS' }],
      meta: { total: 1 },
    });
    const xml = await (await GET()).text();
    expect(xml).toContain('<title>Cards – 55 PCS</title>');
    expect(xml).toContain('<description>Real description of toy-0.</description>');
  });

  it('falls back to the template for one product when its detail lookup fails', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    getProducts.mockResolvedValueOnce({ success: true, data: [products[1]!], meta: { total: 1 } });
    const xml = await (await GET()).text();
    // "Generic" is a catalogue placeholder, not a brand: never advertised to Google.
    expect(xml).toContain('Toy 1 — available at Khilona Junction.');
    expect(xml).not.toContain('Generic');
    expect(xml).not.toContain('<g:brand>');
  });

  it('trims stray whitespace from category names in product_type', async () => {
    const { GET } = await import('../../app/feed/google-merchant.xml/route');
    getProducts.mockResolvedValueOnce({
      success: true,
      data: [{ ...products[1]!, category: { name: 'Baby & Toddler ', slug: 'baby-toddler' } }],
      meta: { total: 1 },
    });
    const xml = await (await GET()).text();
    expect(xml).toContain('<g:product_type>Baby &amp; Toddler</g:product_type>');
  });
});
