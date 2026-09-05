import { describe, expect, it } from 'vitest';
import { assembleResolvedMedia, cardThumbnail, type ResolvedMediaItem } from '../src/modules/pim/media-resolver';

function item(partial: Partial<ResolvedMediaItem> & { id: string; url: string }): ResolvedMediaItem {
  return {
    productId: 'p1',
    assetId: partial.id,
    role: 'gallery',
    variantId: null,
    sortOrder: 0,
    alt: null,
    variants: {},
    width: null,
    height: null,
    blurHash: null,
    ...partial,
  };
}

describe('media resolver — DAM renditions', () => {
  it('surfaces the thumbnail image renditions and blurhash for cards', () => {
    const resolved = assembleResolvedMedia('p1', [
      item({ id: 'a', url: 'https://cdn/a.jpg', role: 'thumbnail', variants: { thumbnail: 'https://cdn/a-150.jpg', small: 'https://cdn/a-320.jpg', medium: 'https://cdn/a-640.jpg', large: 'https://cdn/a-1280.jpg', webp: 'https://cdn/a.webp', avif: 'https://cdn/a.avif' }, blurHash: 'LEHV6nWB2yk8', width: 2000, height: 2000 }),
      item({ id: 'b', url: 'https://cdn/b.jpg', role: 'gallery', sortOrder: 1 }),
    ], []);
    expect(resolved.thumbnail).toBe('https://cdn/a.jpg');
    expect(resolved.thumbnailVariants.small).toBe('https://cdn/a-320.jpg');
    expect(resolved.thumbnailBlurHash).toBe('LEHV6nWB2yk8');
    expect(resolved.items[0]?.variants.avif).toBe('https://cdn/a.avif');
    expect(resolved.items[1]?.variants).toEqual({});
  });

  it('falls back to product_images rows with no renditions', () => {
    const resolved = assembleResolvedMedia('p1', [], [
      { id: 'legacy-1', url: 'https://cdn/legacy.jpg', sortOrder: 0, width: 800, height: 800, blurHash: 'LKO2' },
    ]);
    expect(resolved.thumbnail).toBe('https://cdn/legacy.jpg');
    expect(resolved.thumbnailVariants).toEqual({});
    expect(resolved.thumbnailBlurHash).toBe('LKO2');
    expect(resolved.items[0]?.width).toBe(800);
  });

  it('produces a null card thumbnail when there is nothing better than the URL', () => {
    expect(cardThumbnail({}, null)).toBeNull();
    expect(cardThumbnail({ large: 'https://cdn/x-1280.jpg' }, null)).toBeNull();
    expect(cardThumbnail({ small: 'https://cdn/x-320.jpg' }, null)).toEqual({ small: 'https://cdn/x-320.jpg', blurHash: null });
    expect(cardThumbnail({}, 'LKO2')).toEqual({ blurHash: 'LKO2' });
  });
});
