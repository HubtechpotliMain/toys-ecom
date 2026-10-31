import { describe, expect, it } from 'vitest';
import {
  GOOGLE_PRODUCT_CATEGORY_MAP,
  GOOGLE_TAXONOMY_PATHS,
} from '../src/modules/catalog/google-product-taxonomy';

// Live storefront category slugs (GET /v1/categories, 2026-10-31), with the
// Barbie Dolls category under its post-0095 slug.
const LIVE_CATEGORY_SLUGS = [
  'musical-toy',
  'stem-toys',
  'diecast',
  'fashion-dolls',
  'action-figure',
  'role-pretend-play',
  'building-construction',
  'plush-soft-toys',
  'educational-learning',
  'outdoor-sports',
  'toys-games',
  'remote-control-rc',
  'arts-crafts',
  'baby-toddler',
  'collectibles',
];

describe('Google product category map', () => {
  it('maps every live storefront category (only 2 of 15 were mapped before)', () => {
    const unmapped = LIVE_CATEGORY_SLUGS.filter((s) => !GOOGLE_PRODUCT_CATEGORY_MAP[s]);
    expect(unmapped).toEqual([]);
  });

  it('only uses paths copied from Google\'s published taxonomy', () => {
    const allowed = new Set<string>(Object.values(GOOGLE_TAXONOMY_PATHS));
    const invalid = Object.entries(GOOGLE_PRODUCT_CATEGORY_MAP).filter(([, path]) => !allowed.has(path));
    expect(invalid).toEqual([]);
  });

  it('no longer emits the two values that do not exist in the taxonomy', () => {
    const values = Object.values(GOOGLE_PRODUCT_CATEGORY_MAP);
    expect(values).not.toContain('Toys & Games > Toys > Collectible Toys');
    expect(values).not.toContain('Arts & Entertainment > Hobbies & Creative Arts > Arts & Crafts Supplies');
  });

  it('classifies dolls as dolls, not as the trademark-named category', () => {
    expect(GOOGLE_PRODUCT_CATEGORY_MAP['fashion-dolls']).toBe(
      'Toys & Games > Toys > Dolls, Playsets & Toy Figures > Dolls',
    );
  });
});
