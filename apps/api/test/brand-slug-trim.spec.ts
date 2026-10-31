import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../src/modules/catalog/catalog.service';

/**
 * Production had the Khilona Junction brand (292 products) at the slug
 * "khilona-junction " — the brand page answered only at
 * /brands/khilona-junction%20 and the clean URL was a 404. Re-saving the slug
 * in admin must store the trimmed value and record the old one for a redirect.
 */
function build(currentSlug: string) {
  const updates: Array<Record<string, unknown>> = [];
  const repo = {
    findBrand: vi.fn(async () => [{ id: 'b1', slug: currentSlug, name: 'Khilona Junction' }]),
    updateBrand: vi.fn(async (_id: string, patch: Record<string, unknown>) => {
      updates.push(patch);
      return [{ id: 'b1', name: 'Khilona Junction', slug: patch.slug ?? currentSlug }];
    }),
  };
  const cache = { onBrandOrCollectionWrite: vi.fn(async () => undefined) };
  const searchSync = { publishUpsert: vi.fn(async () => undefined) };
  const slugManager = { onSlugChange: vi.fn(async () => undefined) };
  const svc = new CatalogService(
    repo as never,
    cache as never,
    searchSync as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    undefined,
    slugManager as never,
  );
  return { svc, updates, slugManager };
}

describe('brand slug on update', () => {
  it('stores a trimmed slug and records the old one so its URL redirects', async () => {
    const { svc, updates, slugManager } = build('khilona-junction ');
    await svc.updateBrand('b1', { slug: 'khilona-junction ' });
    expect(updates[0]?.slug).toBe('khilona-junction');
    expect(slugManager.onSlugChange).toHaveBeenCalledWith(
      expect.objectContaining({ oldSlug: 'khilona-junction ', newSlug: 'khilona-junction', pathPrefix: '/brands' }),
    );
  });

  it('trims surrounding whitespace typed into the field', async () => {
    const { svc, updates } = build('old-slug');
    await svc.updateBrand('b1', { slug: '  new-slug  ' });
    expect(updates[0]?.slug).toBe('new-slug');
  });
});
