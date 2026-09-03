import { describe, expect, it } from 'vitest';
import {
  deriveVariantImages,
  resolveMediaForVariant,
  resolveVariantThumbnailUrl,
  toggleVariantMediaAssignment,
  toCheckoutView,
  type ProductMedia,
  type ProductView,
} from '@repo/types';

const baseMedia = (overrides: Partial<ProductMedia> & { id: string; url: string }): ProductMedia => ({
  productId: 'p1',
  assetId: `asset-${overrides.id}`,
  role: 'gallery',
  sortOrder: 0,
  variantId: null,
  ...overrides,
});

describe('resolveMediaForVariant', () => {
  const black124 = 'v-black-124';
  const black132 = 'v-black-132';
  const red124 = 'v-red-124';

  const media = [
    baseMedia({ id: 'm1', url: 'https://cdn/black-124.jpg', variantId: black124, sortOrder: 0 }),
    baseMedia({ id: 'm2', url: 'https://cdn/black-132.jpg', variantId: black132, sortOrder: 1 }),
    baseMedia({ id: 'm3', url: 'https://cdn/red-124.jpg', variantId: red124, sortOrder: 2 }),
    baseMedia({ id: 'm4', url: 'https://cdn/common.jpg', variantId: null, sortOrder: 3 }),
  ];

  it('returns exact variant media first, then shared product media', () => {
    const resolved = resolveMediaForVariant(media, black132);
    expect(resolved.map((m) => m.url)).toEqual(['https://cdn/black-132.jpg', 'https://cdn/common.jpg']);
  });

  it('never returns another variant media when exact variant has its own', () => {
    const resolved = resolveMediaForVariant(media, black132);
    expect(resolved.some((m) => m.url?.includes('black-124'))).toBe(false);
    expect(resolved.some((m) => m.url?.includes('red-124'))).toBe(false);
  });

  it('falls back to shared product media when variant has none', () => {
    const resolved = resolveMediaForVariant(media, 'v-no-media');
    expect(resolved.map((m) => m.url)).toEqual(['https://cdn/common.jpg']);
  });

  it('excludes product-level rows whose asset belongs to another variant', () => {
    // The admin keeps the product-level row when tagging an asset to a
    // variant, so the same assetId appears twice. The untagged copy of a
    // variant-owned asset must not leak into another colour's gallery.
    const withDualRows = [
      baseMedia({ id: 'm-red-shared', url: 'https://cdn/red.jpg', variantId: null, sortOrder: 0 }),
      { ...baseMedia({ id: 'm-red-tag', url: 'https://cdn/red.jpg', variantId: 'v-red', sortOrder: 1 }), assetId: 'asset-m-red-shared' },
      baseMedia({ id: 'm-black-tag', url: 'https://cdn/black.jpg', variantId: 'v-black', sortOrder: 2 }),
      baseMedia({ id: 'm-box', url: 'https://cdn/box.jpg', variantId: null, sortOrder: 3 }),
    ];
    expect(resolveMediaForVariant(withDualRows, 'v-black').map((m) => m.url)).toEqual([
      'https://cdn/black.jpg',
      'https://cdn/box.jpg',
    ]);
  });

  it('never returns an empty gallery when every asset belongs to another variant', () => {
    const allTagged = [
      baseMedia({ id: 'x1', url: 'https://cdn/a.jpg', variantId: 'v-a' }),
      baseMedia({ id: 'x2', url: 'https://cdn/b.jpg', variantId: 'v-b' }),
    ];
    expect(resolveMediaForVariant(allTagged, 'v-orphan')).toHaveLength(2);
  });

  it('deduplicates rows that point at the same asset', () => {
    const dupes = [
      { ...baseMedia({ id: 'd1', url: 'https://cdn/a.jpg', variantId: 'v1', sortOrder: 0 }), assetId: 'asset-a' },
      { ...baseMedia({ id: 'd2', url: 'https://cdn/a.jpg', variantId: null, sortOrder: 1 }), assetId: 'asset-a' },
    ];
    expect(resolveMediaForVariant(dupes, 'v1')).toHaveLength(1);
  });

  it('returns all media when nothing is variant-tagged (legacy)', () => {
    const legacy = [
      baseMedia({ id: 'l1', url: 'https://cdn/a.jpg', variantId: null }),
      baseMedia({ id: 'l2', url: 'https://cdn/b.jpg', variantId: null }),
    ];
    expect(resolveMediaForVariant(legacy, 'any-variant').map((m) => m.url)).toEqual([
      'https://cdn/a.jpg',
      'https://cdn/b.jpg',
    ]);
  });
});

describe('resolveVariantThumbnailUrl', () => {
  it('prefers exact variant thumbnail', () => {
    const media = [
      baseMedia({ id: 't1', url: 'https://cdn/product.jpg', role: 'thumbnail', variantId: null }),
      baseMedia({ id: 't2', url: 'https://cdn/variant.jpg', role: 'gallery', variantId: 'v1' }),
    ];
    expect(resolveVariantThumbnailUrl(media, 'v1')).toBe('https://cdn/variant.jpg');
  });
});

describe('deriveVariantImages', () => {
  it('filters canonical media by variant id', () => {
    const media = [
      baseMedia({ id: 'a', url: 'https://cdn/a.jpg', variantId: 'v1' }),
      baseMedia({ id: 'b', url: 'https://cdn/b.jpg', variantId: 'v2' }),
    ];
    expect(deriveVariantImages(media, 'v1')).toHaveLength(1);
    expect(deriveVariantImages(media, 'v1')[0]?.url).toBe('https://cdn/a.jpg');
  });
});

describe('toCheckoutView variant thumbnail', () => {
  const product = {
    id: 'p1',
    slug: 'toy',
    general: { name: 'Test Toy' },
    media: [
      baseMedia({ id: 'c1', url: 'https://cdn/product.jpg', role: 'thumbnail', variantId: null }),
      baseMedia({ id: 'c2', url: 'https://cdn/red.jpg', role: 'gallery', variantId: 'v-red' }),
    ],
    variants: [
      {
        id: 'v-red',
        sku: 'RED',
        isDefault: true,
        status: 'active',
        attributes: { color: 'Red' },
        pricing: {
          sellingPrice: '100',
          mrp: null,
          compareAtPrice: null,
          currency: 'INR',
          gstRate: '18',
          hsnCode: null,
        },
        inventory: {
          inStock: true,
          quantity: 5,
          reservedQuantity: 0,
          lowStock: false,
          lowStockThreshold: 5,
          trackInventory: true,
          backorders: false,
          minOrderQty: 1,
          maxOrderQty: null,
        },
        images: [],
      },
    ],
  } as unknown as ProductView;

  it('uses variant-scoped media for checkout thumbnail', () => {
    const checkout = toCheckoutView(product, 'v-red');
    expect(checkout.thumbnailUrl).toBe('https://cdn/red.jpg');
    expect(checkout.name).toBe('Test Toy');
  });
});

describe('toggleVariantMediaAssignment', () => {
  it('adds separate rows per variant without mutating existing', () => {
    const rows = [
      { assetId: 'a1', role: 'gallery', sortOrder: 0, variantId: 'v-black-124' as string | null },
    ];
    const next = toggleVariantMediaAssignment(rows, 'a1', 'v-red-124', true);
    expect(next).toHaveLength(2);
    expect(next.filter((r) => r.assetId === 'a1' && r.variantId === 'v-black-124')).toHaveLength(1);
    expect(next.filter((r) => r.assetId === 'a1' && r.variantId === 'v-red-124')).toHaveLength(1);
  });

  it('removes only the unchecked variant row', () => {
    const rows = [
      { assetId: 'a1', role: 'gallery', sortOrder: 0, variantId: 'v-black-124' },
      { assetId: 'a1', role: 'gallery', sortOrder: 1, variantId: 'v-red-124' },
    ];
    const next = toggleVariantMediaAssignment(rows, 'a1', 'v-red-124', false);
    expect(next).toHaveLength(1);
    expect(next[0]?.variantId).toBe('v-black-124');
  });
});
