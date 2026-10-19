import { beforeEach, describe, expect, it, vi } from 'vitest';

class ApiClientError extends Error {
  constructor(public status: number) {
    super(`API ${status}`);
  }
}

const getProduct = vi.fn();
const getCategory = vi.fn();
const followLegacyRedirect = vi.fn(async (_path: string): Promise<void> => undefined);
const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', () => ({ notFound: () => notFound() }));
vi.mock('@/lib/api-client', () => ({ ApiClientError }));
vi.mock('@/lib/api', () => ({ catalogApi: { getProduct: (s: string) => getProduct(s), getCategory: (s: string) => getCategory(s) } }));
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

  it('does not turn a transient API failure into a 404', async () => {
    const { gateProduct } = await import('../seo/route-gates');
    getProduct.mockRejectedValue(new ApiClientError(503));
    await expect(gateProduct('a')).resolves.toBeUndefined();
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

  it('ignores non-404 failures', async () => {
    const { gateCategory } = await import('../seo/route-gates');
    getCategory.mockRejectedValue(new Error('network'));
    await expect(gateCategory('diecast')).resolves.toBeUndefined();
  });
});
