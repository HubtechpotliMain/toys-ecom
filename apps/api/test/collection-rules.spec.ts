/**
 * Regression cover for rule-driven collections.
 *
 * `collections.rules` had been writable from the admin since the schema was
 * written but was never read, so every non-manual collection resolved to zero
 * products (which is how /collections/offers came to 404 — there was no way to
 * make an Offers page that worked, so no row was ever created). These lock in
 * the contract catalog.service.getCollection now implements:
 *
 *   - hand-picked products always win over rules;
 *   - rules translate onto the same listProducts filters the PLP facets use;
 *   - a rule naming a category/brand that no longer exists resolves to nothing
 *     rather than silently widening to the whole catalogue.
 *
 * Only `repo` and `catalogCache` are exercised, so the service is built from
 * its prototype instead of fabricating its dozen injected collaborators.
 */
import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { CatalogService } from '../src/modules/catalog/catalog.service';

type ListProductsFilters = Parameters<
  import('../src/modules/catalog/catalog.repository').CatalogRepository['listProducts']
>[0];

function buildService(repo: Record<string, unknown>) {
  const service = Object.create(CatalogService.prototype) as CatalogService;
  Object.assign(service, {
    repo,
    // Pass-through cache: these tests are about resolution, not caching.
    catalogCache: { getOrSet: (_k: string, _ttl: unknown, fn: () => unknown) => fn() },
  });
  return service;
}

const COLLECTION = {
  id: 'c1',
  name: 'Offers & Deals',
  slug: 'offers',
  collectionType: 'rule_based',
  rules: { minDiscountPercent: 20, inStock: true, sort: 'discount', limit: 60 },
};

describe('getCollection — rule-driven membership', () => {
  it('404s for a slug with no row', async () => {
    const service = buildService({ findCollectionBySlug: vi.fn().mockResolvedValue([]) });
    await expect(service.getCollection('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('translates rules onto listProducts filters', async () => {
    const listProducts = vi.fn().mockResolvedValue([{ id: 'p1' }]);
    const service = buildService({
      findCollectionBySlug: vi.fn().mockResolvedValue([COLLECTION]),
      listCollectionProductIds: vi.fn().mockResolvedValue([]),
      listProducts,
      mapToCardViews: vi.fn().mockResolvedValue([{ id: 'p1' }]),
    });

    const result = await service.getCollection('offers', { limit: 24 });

    const filters = listProducts.mock.calls[0]![0] as ListProductsFilters;
    expect(filters.minDiscountPercent).toBe(20);
    expect(filters.inStockOnly).toBe(true);
    expect(filters.sort).toBe('discount');
    expect(filters.limit).toBe(60);
    expect(result.products).toHaveLength(1);
    expect(result.resolvedBy).toBe('rules');
  });

  it('caps the rule limit so a typo cannot ask for the whole catalogue', async () => {
    const listProducts = vi.fn().mockResolvedValue([]);
    const service = buildService({
      findCollectionBySlug: vi
        .fn()
        .mockResolvedValue([{ ...COLLECTION, rules: { minDiscountPercent: 20, limit: 100000 } }]),
      listCollectionProductIds: vi.fn().mockResolvedValue([]),
      listProducts,
      mapToCardViews: vi.fn().mockResolvedValue([]),
    });

    await service.getCollection('offers');
    expect((listProducts.mock.calls[0]![0] as ListProductsFilters).limit).toBe(100);
  });

  it('prefers hand-picked products over rules', async () => {
    const listProducts = vi.fn();
    const listCardViews = vi.fn().mockResolvedValue([{ id: 'curated' }]);
    const service = buildService({
      findCollectionBySlug: vi.fn().mockResolvedValue([COLLECTION]),
      listCollectionProductIds: vi.fn().mockResolvedValue([{ productId: 'curated' }]),
      listProducts,
      mapToCardViews: vi.fn(),
    });
    // listCardViews is a method on the service itself.
    Object.assign(service, { listCardViews });

    const result = await service.getCollection('offers');
    expect(listProducts).not.toHaveBeenCalled();
    expect(result.resolvedBy).toBe('manual');
    expect(result.products).toEqual([{ id: 'curated' }]);
  });

  it('resolves to nothing when a rule names a category that no longer exists', async () => {
    const listProducts = vi.fn();
    const service = buildService({
      findCollectionBySlug: vi
        .fn()
        .mockResolvedValue([{ ...COLLECTION, rules: { categorySlug: 'deleted-category' } }]),
      listCollectionProductIds: vi.fn().mockResolvedValue([]),
      findCategoryBySlug: vi.fn().mockResolvedValue([]),
      listProducts,
      mapToCardViews: vi.fn(),
    });

    const result = await service.getCollection('offers');
    expect(listProducts).not.toHaveBeenCalled();
    expect(result.products).toEqual([]);
    expect(result.resolvedBy).toBe('empty');
  });

  it('returns no products for a manual collection with neither members nor rules', async () => {
    const service = buildService({
      findCollectionBySlug: vi
        .fn()
        .mockResolvedValue([{ ...COLLECTION, collectionType: 'manual', rules: null }]),
      listCollectionProductIds: vi.fn().mockResolvedValue([]),
      listProducts: vi.fn(),
      mapToCardViews: vi.fn(),
    });

    const result = await service.getCollection('empty-one');
    expect(result.products).toEqual([]);
    expect(result.resolvedBy).toBe('empty');
  });
});
