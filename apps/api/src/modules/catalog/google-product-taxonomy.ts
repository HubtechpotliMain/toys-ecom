/**
 * Maps internal category slugs to Google's public Product Taxonomy
 * (https://support.google.com/merchants/answer/6324436), for the optional
 * `g:google_product_category` field in the Merchant Center feed.
 *
 * Every value is copied verbatim from Google's published file
 * taxonomy-with-ids.en-US.txt (version 2021-09-21, fetched 2026-10-31); the
 * numeric id is noted beside each. GOOGLE_TAXONOMY_PATHS lists exactly those
 * paths and the test suite rejects any mapping outside it, because an invalid
 * path is not "close enough": Merchant Center flags it and ignores it. Two
 * earlier values ("Toys > Collectible Toys", "Arts & Crafts Supplies") did not
 * exist in the taxonomy at all.
 *
 * Where a storefront category mixes product types (Collectible Toys holds
 * cameras, keychains and figures; Toys & Games holds card games and fidget
 * toys), it maps to the nearest correct parent rather than a wrong leaf.
 * Unmapped slugs are simply omitted from the feed rather than guessed.
 *
 * This lives here (backend config), not hardcoded in the frontend feed route,
 * so the mapping stays in one maintainable place as the real category list
 * grows — extend this object, no frontend changes needed.
 */
export const GOOGLE_TAXONOMY_PATHS = {
  toysAndGames: 'Toys & Games', // 1239
  toys: 'Toys & Games > Toys', // 1253
  musicalToys: 'Toys & Games > Toys > Musical Toys', // 1264
  educationalToys: 'Toys & Games > Toys > Educational Toys', // 1262
  playVehicles: 'Toys & Games > Toys > Play Vehicles', // 2505
  dolls: 'Toys & Games > Toys > Dolls, Playsets & Toy Figures > Dolls', // 1257
  actionFigures: 'Toys & Games > Toys > Dolls, Playsets & Toy Figures > Action & Toy Figures', // 6058
  stuffedAnimals: 'Toys & Games > Toys > Dolls, Playsets & Toy Figures > Stuffed Animals', // 1259
  pretendPlay: 'Toys & Games > Toys > Pretend Play', // 3229
  buildingToys: 'Toys & Games > Toys > Building Toys', // 1254
  sportsToys: 'Toys & Games > Toys > Sports Toys', // 1266
  remoteControlToys: 'Toys & Games > Toys > Remote Control Toys', // 2546
  artAndDrawingToys: 'Toys & Games > Toys > Art & Drawing Toys', // 3731
  babyToys: 'Baby & Toddler > Baby Toys & Activity Equipment', // 2847
  outdoorPlay: 'Toys & Games > Outdoor Play Equipment', // 1249
  puzzles: 'Toys & Games > Puzzles', // 3867
} as const;

const T = GOOGLE_TAXONOMY_PATHS;

export const GOOGLE_PRODUCT_CATEGORY_MAP: Record<string, string> = {
  // Live storefront categories (October 2026).
  'musical-toy': T.musicalToys,
  'stem-toys': T.educationalToys,
  diecast: T.playVehicles,
  'fashion-dolls': T.dolls,
  'barbie-dolls': T.dolls, // pre-rename slug (migration 0095)
  'action-figure': T.actionFigures,
  'role-pretend-play': T.pretendPlay,
  'building-construction': T.buildingToys,
  'plush-soft-toys': T.stuffedAnimals,
  'educational-learning': T.educationalToys,
  'outdoor-sports': T.sportsToys,
  'toys-games': T.toysAndGames,
  'remote-control-rc': T.remoteControlToys,
  'arts-crafts': T.artAndDrawingToys,
  'baby-toddler': T.babyToys,
  collectibles: T.toys,
  // Categories seeded by database/src/seeds/02-catalog.ts.
  'action-figures': T.actionFigures,
  'building-blocks': T.buildingToys,
  'dolls-plush': T.stuffedAnimals,
  'educational-toys': T.educationalToys,
  'outdoor-play': T.outdoorPlay,
  'puzzles-games': T.puzzles,
  'remote-control': T.remoteControlToys,
  'baby-toys': T.babyToys,
};

export function resolveGoogleProductCategory(categorySlug: string): string | undefined {
  return GOOGLE_PRODUCT_CATEGORY_MAP[categorySlug];
}
