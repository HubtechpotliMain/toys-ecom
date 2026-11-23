import { describe, expect, it, vi } from 'vitest';
import { ProductLifecycleEvents } from '../src/modules/pim/product-lifecycle.events';

/**
 * PIM writes (SEO, search keywords, content, specs, …) go through
 * ProductLifecycleEvents. The assembled product is cached under
 * `catalog:pdp:{id|slug}` and read back by BOTH the storefront and the admin
 * wizard; the wizard used to refetch the stale entry after every save and
 * re-seed its form from it. The fan-out must evict that cache and must never
 * let a cache/search failure surface to the caller.
 */
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('ProductLifecycleEvents', () => {
  it('evicts the catalog product cache and publishes a search upsert', async () => {
    const searchSync = { publishProductUpsert: vi.fn(async () => null), publishProductDelete: vi.fn(async () => null) };
    const catalogCache = { onProductWrite: vi.fn(async () => null) };
    const events = new ProductLifecycleEvents(searchSync as never, catalogCache as never);

    events.emit('seo.updated', 'p1');
    await flush();

    expect(catalogCache.onProductWrite).toHaveBeenCalledWith('pim:seo.updated', 'p1');
    expect(searchSync.publishProductUpsert).toHaveBeenCalledWith('p1', 'pim:seo.updated');
    expect(searchSync.publishProductDelete).not.toHaveBeenCalled();
  });

  it('routes unpublish to a search delete while still evicting the cache', async () => {
    const searchSync = { publishProductUpsert: vi.fn(async () => null), publishProductDelete: vi.fn(async () => null) };
    const catalogCache = { onProductWrite: vi.fn(async () => null) };
    const events = new ProductLifecycleEvents(searchSync as never, catalogCache as never);

    events.emit('product.unpublished', 'p2');
    await flush();

    expect(catalogCache.onProductWrite).toHaveBeenCalledWith('pim:product.unpublished', 'p2');
    expect(searchSync.publishProductDelete).toHaveBeenCalledWith('p2', 'pim:product.unpublished');
  });

  it('works with no cache / search wired (unit contexts) and swallows downstream failures', async () => {
    const bare = new ProductLifecycleEvents();
    expect(() => bare.emit('product.updated', 'p3')).not.toThrow();

    const failing = { onProductWrite: vi.fn(async () => { throw new Error('redis down'); }) };
    const events = new ProductLifecycleEvents(undefined, failing as never);
    expect(() => events.emit('content.updated', 'p4')).not.toThrow();
    await flush();
    expect(failing.onProductWrite).toHaveBeenCalled();
  });
});
