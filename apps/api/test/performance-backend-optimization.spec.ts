import { describe, expect, it } from 'vitest';
import { CACHE_NAMESPACES } from '../src/modules/performance/performance.constants';

describe('Phase 17.2 — Cache invalidation wiring', () => {
  it('maps catalog keys under product namespace', () => {
    expect(CACHE_NAMESPACES.product.prefix).toBe('catalog:');
    expect(CACHE_NAMESPACES.search.prefix).toBe('search:');
    expect(CACHE_NAMESPACES.cms.prefix).toBe('cms:');
  });

  it('loads catalog cache service', async () => {
    const mod = await import('../src/modules/catalog/catalog-cache.service');
    expect(mod.CatalogCacheService).toBeDefined();
  }, 15000);

  it('loads cms cache invalidation with performance engine', async () => {
    const mod = await import('../src/modules/cms/engines/cms-cache-invalidation.service');
    expect(mod.CmsCacheInvalidationService).toBeDefined();
  });

  it('loads search cache with performance engine', async () => {
    const mod = await import('../src/modules/search/engines/search-cache.service');
    expect(mod.SearchCacheService).toBeDefined();
  });
});
