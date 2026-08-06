import { describe, expect, it } from 'vitest';
import { assembleResolvedMedia } from '../src/modules/pim/media-resolver';

describe('assembleResolvedMedia', () => {
  it('prefers thumbnail → primary → lowest sort over gallery', () => {
    const resolved = assembleResolvedMedia(
      'p1',
      [
        {
          id: '1',
          productId: 'p1',
          assetId: 'a1',
          role: 'gallery',
          variantId: null,
          sortOrder: 0,
          url: 'https://cdn/gallery.jpg',
          alt: null,
        },
        {
          id: '2',
          productId: 'p1',
          assetId: 'a2',
          role: 'thumbnail',
          variantId: null,
          sortOrder: 5,
          url: 'https://cdn/thumb.jpg',
          alt: null,
        },
        {
          id: '3',
          productId: 'p1',
          assetId: 'a3',
          role: 'primary',
          variantId: null,
          sortOrder: 1,
          url: 'https://cdn/primary.jpg',
          alt: null,
        },
      ],
      [],
    );
    expect(resolved.thumbnail).toBe('https://cdn/thumb.jpg');
    expect(resolved.primary).toBe('https://cdn/primary.jpg');
    expect(resolved.gallery).toContain('https://cdn/gallery.jpg');
  });

  it('falls back to legacy product_images when PIM empty', () => {
    const resolved = assembleResolvedMedia(
      'p2',
      [],
      [
        { id: 'l1', url: 'https://cdn/legacy.jpg', alt: 'x', sortOrder: 0, variantId: null },
        { id: 'l2', url: 'https://cdn/legacy2.jpg', alt: null, sortOrder: 1, variantId: null },
      ],
    );
    expect(resolved.thumbnail).toBe('https://cdn/legacy.jpg');
    expect(resolved.items).toHaveLength(2);
    expect(resolved.items[0]?.role).toBe('thumbnail');
  });

  it('returns empty structure when no media', () => {
    const resolved = assembleResolvedMedia('p3', [], []);
    expect(resolved.thumbnail).toBeNull();
    expect(resolved.hasVideo).toBe(false);
    expect(resolved.items).toEqual([]);
  });

  it('detects video role', () => {
    const resolved = assembleResolvedMedia(
      'p4',
      [
        {
          id: 'v1',
          productId: 'p4',
          assetId: 'av',
          role: 'video',
          variantId: null,
          sortOrder: 0,
          url: 'https://cdn/vid.mp4',
          alt: null,
        },
        {
          id: 'g1',
          productId: 'p4',
          assetId: 'ag',
          role: 'gallery',
          variantId: null,
          sortOrder: 1,
          url: 'https://cdn/g.jpg',
          alt: null,
        },
      ],
      [],
    );
    expect(resolved.hasVideo).toBe(true);
    expect(resolved.thumbnail).toBe('https://cdn/g.jpg');
  });
});
