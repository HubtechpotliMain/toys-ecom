import { describe, expect, it } from 'vitest';
import { deriveVariantImages } from '@repo/types';

describe('ProductView variant images projection', () => {
  it('deriveVariantImages matches assembler filter semantics', () => {
    const media = [
      {
        id: 'm1',
        productId: 'p1',
        assetId: 'a1',
        role: 'gallery',
        variantId: 'v1',
        sortOrder: 0,
        url: 'https://cdn/v1.jpg',
      },
      {
        id: 'm2',
        productId: 'p1',
        assetId: 'a2',
        role: 'gallery',
        variantId: 'v2',
        sortOrder: 1,
        url: 'https://cdn/v2.jpg',
      },
      {
        id: 'm3',
        productId: 'p1',
        assetId: 'a3',
        role: 'gallery',
        variantId: null,
        sortOrder: 2,
        url: 'https://cdn/common.jpg',
      },
    ];
    const v1Images = deriveVariantImages(media, 'v1');
    expect(v1Images).toHaveLength(1);
    expect(v1Images[0]?.url).toBe('https://cdn/v1.jpg');
    expect(deriveVariantImages(media, 'v2')[0]?.url).toBe('https://cdn/v2.jpg');
  });
});
