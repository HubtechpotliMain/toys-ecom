import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revalidateStorefrontTags, STOREFRONT_TAXONOMY_TAGS } from '../src/common/storefront-revalidate';
import { CatalogCacheService } from '../src/modules/catalog/catalog-cache.service';

// Next's fetch cache keeps a stale 200 forever once the API answers 404 for a
// renamed or deleted slug (it only stores 200 refetches), so taxonomy writes
// and boots must revalidate the storefront's tags.

const env = { ...process.env };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  process.env.WEB_URL = 'https://www.example.test/';
  process.env.REVALIDATE_SECRET = 'secret-for-tests';
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...env };
});

describe('revalidateStorefrontTags', () => {
  it('posts one revalidation per tag, with the secret in a header (never the URL)', async () => {
    const res = await revalidateStorefrontTags(['category', 'brand']);
    expect(res).toEqual({ results: [{ tag: 'category', ok: true }, { tag: 'brand', ok: true }] });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      'https://www.example.test/api/revalidate?tag=category',
      'https://www.example.test/api/revalidate?tag=brand',
    ]);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST', headers: { 'x-revalidate-secret': 'secret-for-tests' } });
    expect(String(fetchMock.mock.calls[0]![0])).not.toContain('secret');
  });

  it('uses WEB_APP_URL, the storefront URL the API config actually defines', async () => {
    delete process.env.WEB_URL;
    delete process.env.STOREFRONT_URL;
    process.env.WEB_APP_URL = 'https://www.khilonajunction.example';
    await revalidateStorefrontTags(['category']);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://www.khilonajunction.example/api/revalidate?tag=category');
  });

  it('is skipped without a secret', async () => {
    delete process.env.REVALIDATE_SECRET;
    delete process.env.JWT_ACCESS_SECRET;
    await expect(revalidateStorefrontTags(['category'])).resolves.toEqual({ skipped: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws: network errors and non-2xx are reported, not raised', async () => {
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED')).mockResolvedValueOnce(new Response('', { status: 401 }));
    const warn = vi.fn();
    const res = await revalidateStorefrontTags(['a', 'b'], warn);
    expect(res).toEqual({ results: [{ tag: 'a', ok: false }, { tag: 'b', ok: false }] });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('covers every taxonomy entry, old slugs included', () => {
    expect(STOREFRONT_TAXONOMY_TAGS).toEqual(['taxonomy', 'category', 'brand', 'collection']);
  });
});

describe('CatalogCacheService storefront revalidation', () => {
  const service = () =>
    new CatalogCacheService(
      { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() } as never,
      { invalidateCatalogTaxonomy: vi.fn().mockResolvedValue(null), recordCacheAccess: vi.fn() } as never,
    );

  it('revalidates the taxonomy tags on a taxonomy write and on boot', async () => {
    delete process.env.VITEST;
    process.env.NODE_ENV = 'production';
    const svc = service();
    await svc.onTaxonomyWrite('update_category');
    svc.onApplicationBootstrap();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(STOREFRONT_TAXONOMY_TAGS.length * 2));
    // The write and the boot run concurrently, so their requests interleave.
    const tags = fetchMock.mock.calls.map((c) => String(c[0]).split('tag=')[1]).sort();
    expect(tags).toEqual([...STOREFRONT_TAXONOMY_TAGS, ...STOREFRONT_TAXONOMY_TAGS].sort());
  });

  it('does nothing under test, so suites that mock fetch are unaffected', async () => {
    process.env.VITEST = 'true';
    const svc = service();
    await svc.onTaxonomyWrite('update_category');
    svc.onApplicationBootstrap();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
