/**
 * Maps internal category slugs to Google's public Product Taxonomy
 * (https://support.google.com/merchants/answer/6324436), for the optional
 * `g:google_product_category` field in the Merchant Center feed.
 *
 * This is a best-effort starting mapping for the categories seeded in this
 * repo today (database/src/seeds/02-catalog.ts) — it is NOT verified against
 * Google's current published taxonomy file and must be reviewed before
 * relying on it for a live feed. Unmapped slugs are simply omitted from the
 * feed rather than guessed.
 *
 * This lives here (backend config), not hardcoded in the frontend feed route,
 * so the mapping stays in one maintainable place as the real category list
 * grows — extend this object, no frontend changes needed.
 */
export const GOOGLE_PRODUCT_CATEGORY_MAP: Record<string, string> = {
  'action-figures': 'Toys & Games > Toys > Action Figures',
  'building-blocks': 'Toys & Games > Toys > Building Toys',
  // Combines dolls + plush internally; Google splits these into separate
  // leaf categories — revisit if/when the catalog separates them too.
  'dolls-plush': 'Toys & Games > Toys > Stuffed Animals & Plush Toys',
  'educational-toys': 'Toys & Games > Toys > Educational Toys',
  'outdoor-play': 'Toys & Games > Outdoor Recreation > Outdoor Games',
  'puzzles-games': 'Toys & Games > Games > Puzzles',
  'remote-control': 'Toys & Games > Toys > Play Vehicles > Radio-Controlled Vehicles',
  'arts-crafts': 'Arts & Entertainment > Hobbies & Creative Arts > Arts & Crafts Supplies',
  'baby-toys': 'Toys & Games > Toys > Baby & Toddler Toys',
  collectibles: 'Toys & Games > Toys > Collectible Toys',
};

export function resolveGoogleProductCategory(categorySlug: string): string | undefined {
  return GOOGLE_PRODUCT_CATEGORY_MAP[categorySlug];
}
