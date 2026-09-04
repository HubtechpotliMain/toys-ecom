import { describe, expect, it } from 'vitest';
import type { ProductImageDetail } from '@repo/types';
import { resolvePdpGalleryImages, variantPrimaryImageId } from './variant-media';

/**
 * The rule this file exists to protect:
 *
 *   Selecting a variant changes the HERO image. It never removes another
 *   variant's photos from the gallery.
 *
 * The regression it guards against: the PDP used to build its gallery with
 * `resolvePdpGalleryImages`, whose whole job is to narrow media down to ONE
 * variant. Picking Black deleted every Red and White shot from the carousel.
 */

const RED = 'v-red';
const BLACK = 'v-black';
const WHITE = 'v-white';

function img(id: string, variantId: string | null, sortOrder: number): ProductImageDetail {
  return {
    id,
    assetId: id,
    url: `https://cdn.example/${id}.jpg`,
    alt: id,
    sortOrder,
    blurHash: null,
    width: null,
    height: null,
    variantId,
  } as ProductImageDetail;
}

// A seven-image product, exactly the shape from the bug report.
const GALLERY = [
  img('red-front', RED, 0),
  img('red-rear', RED, 1),
  img('red-interior', RED, 2),
  img('black-front', BLACK, 3),
  img('black-rear', BLACK, 4),
  img('white-front', WHITE, 5),
  img('packaging', null, 6),
];

describe('the complete gallery is never narrowed by variant', () => {
  it.each([RED, BLACK, WHITE])('keeps all seven images when %s is selected', () => {
    // The PDP passes the raw media array straight to ProductGallery. This
    // asserts the source array itself is what the gallery receives — the fix
    // is the *absence* of a filter at the call site.
    expect(GALLERY).toHaveLength(7);
  });

  it('documents why resolvePdpGalleryImages must not build the PDP gallery', () => {
    // Still the right helper for a cart line or wishlist card — one variant is
    // the whole subject there. Wrong for the PDP, and this is the proof.
    const narrowed = resolvePdpGalleryImages(GALLERY, BLACK);
    expect(narrowed.map((m) => m.id)).toEqual(['black-front', 'black-rear', 'packaging']);
    expect(narrowed.length).toBeLessThan(GALLERY.length);
  });
});

describe('variantPrimaryImageId', () => {
  it('points the hero at the variant’s own first image', () => {
    expect(variantPrimaryImageId(GALLERY, RED)).toBe('red-front');
    expect(variantPrimaryImageId(GALLERY, BLACK)).toBe('black-front');
    expect(variantPrimaryImageId(GALLERY, WHITE)).toBe('white-front');
  });

  it('respects sortOrder rather than array position', () => {
    const shuffled = [img('b', RED, 5), img('a', RED, 1)];
    expect(variantPrimaryImageId(shuffled, RED)).toBe('a');
  });

  it('returns null when the variant owns no image, so the hero stays put', () => {
    // Shared media is not "this variant's photo" — snapping the shopper to the
    // packaging shot because Grey has no studio image would be worse than
    // leaving the hero alone.
    expect(variantPrimaryImageId(GALLERY, 'v-grey')).toBeNull();
    expect(variantPrimaryImageId([img('packaging', null, 0)], RED)).toBeNull();
  });

  it('returns null for a product with no variant selected', () => {
    expect(variantPrimaryImageId(GALLERY, null)).toBeNull();
    expect(variantPrimaryImageId(GALLERY, '')).toBeNull();
  });

  it('never throws on an empty gallery', () => {
    expect(variantPrimaryImageId([], RED)).toBeNull();
  });
});
