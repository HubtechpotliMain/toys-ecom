import { beforeEach, describe, expect, it, vi } from 'vitest';

class ApiClientError extends Error {
  constructor(public status: number) {
    super(`API ${status}`);
  }
}

const getProduct = vi.fn();
const getCategory = vi.fn();
const getLanding = vi.fn();
const followLegacyRedirect = vi.fn(async (_path: string): Promise<void> => undefined);
const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', () => ({ notFound: () => notFound() }));
vi.mock('@/lib/api-client', () => ({ ApiClientError }));
vi.mock('@/lib/api', () => ({
  catalogApi: { getProduct: (s: string) => getProduct(s), getCategory: (s: string) => getCategory(s) },
  discoveryApi: { getLanding: (t: string, s: string) => getLanding(t, s) },
}));
vi.mock('@/lib/seo/legacy-redirect', () => ({ followLegacyRedirect: (p: string) => followLegacyRedirect(p) }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('gateProduct', () => {
  it('passes for an existing product', async () => {
    const { gateProduct } = await import('../seo/route-gates');
    getProduct.mockResolvedValue({ data: { product: { slug: 'a' } } });
    await expect(gateProduct('a')).resolves.toBeUndefined();
    expect(notFound).not.toHaveBeenCalled();
  });

  it('404s after trying the slug-history redirect when the API says 404', async () => {
    const { gateProduct } = await import('../seo/route-gates');
    getProduct.mockRejectedValue(new ApiClientError(404));
    await expect(gateProduct('gone')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(followLegacyRedirect).toHaveBeenCalledWith('/products/gone');
  });

  it('404s when the API returns no product', async () => {
    const { gateProduct } = await import('../seo/route-gates');
    getProduct.mockResolvedValue({ data: null });
    await expect(gateProduct('x')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('rethrows a transient API failure instead of 404ing or passing a page that would cache "not found"', async () => {
    const { gateProduct } = await import('../seo/route-gates');
    for (const status of [429, 503, 0]) {
      const err = new ApiClientError(status);
      getProduct.mockRejectedValue(err);
      await expect(gateProduct('a')).rejects.toBe(err);
    }
    expect(notFound).not.toHaveBeenCalled();
    expect(followLegacyRedirect).not.toHaveBeenCalled();
  });
});

describe('gateCategory', () => {
  it('passes for an existing category', async () => {
    const { gateCategory } = await import('../seo/route-gates');
    getCategory.mockResolvedValue({ data: { slug: 'diecast' } });
    await expect(gateCategory('diecast')).resolves.toBeUndefined();
  });

  it('404s for an unknown category after the redirect lookup', async () => {
    const { gateCategory } = await import('../seo/route-gates');
    getCategory.mockRejectedValue(new ApiClientError(404));
    await expect(gateCategory('nope')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(followLegacyRedirect).toHaveBeenCalledWith('/categories/nope');
  });

  it('rethrows non-404 failures', async () => {
    const { gateCategory } = await import('../seo/route-gates');
    getCategory.mockRejectedValue(new Error('network'));
    await expect(gateCategory('diecast')).rejects.toThrow('network');
    expect(notFound).not.toHaveBeenCalled();
  });
});

describe('gateExploreLanding', () => {
  it('passes for a known dimension', async () => {
    const { gateExploreLanding } = await import('../seo/route-gates');
    getLanding.mockResolvedValue({ data: { dimension: { slug: 'birthday-gifts' } } });
    await expect(gateExploreLanding('occasion', 'birthday-gifts')).resolves.toBeUndefined();
    expect(notFound).not.toHaveBeenCalled();
  });

  it('404s an unknown type without calling the API', async () => {
    const { gateExploreLanding } = await import('../seo/route-gates');
    await expect(gateExploreLanding('not-a-type', 'x')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(getLanding).not.toHaveBeenCalled();
  });

  it('404s an unknown slug the API reports as 404', async () => {
    const { gateExploreLanding } = await import('../seo/route-gates');
    getLanding.mockRejectedValue(new ApiClientError(404));
    await expect(gateExploreLanding('occasion', 'nope')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('404s when the API answers without a dimension', async () => {
    const { gateExploreLanding } = await import('../seo/route-gates');
    getLanding.mockResolvedValue({ data: { dimension: null } });
    await expect(gateExploreLanding('occasion', 'empty')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('rethrows a transient API failure', async () => {
    const { gateExploreLanding } = await import('../seo/route-gates');
    getLanding.mockRejectedValue(new ApiClientError(429));
    await expect(gateExploreLanding('occasion', 'birthday-gifts')).rejects.toBeInstanceOf(ApiClientError);
    expect(notFound).not.toHaveBeenCalled();
  });
});
