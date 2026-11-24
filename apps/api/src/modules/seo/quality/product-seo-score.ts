/**
 * Product SEO quality score: one transparent rule table.
 *
 * It is a quality-control indicator for staff. Every point is tied to a
 * named check, and the dashboard shows the failed checks, not just a number.
 * It is not a Google score and predicts nothing about rankings.
 *
 * Two deliberate properties:
 *  - It rewards recorded facts and uniqueness, never length for its own sake
 *    (a description past 300 characters earns nothing more) and has no
 *    keyword-density check.
 *  - It only reads stored data. A failed fact check ("no age range") is a
 *    request for staff to enter the real value. Nothing here generates one.
 *
 * It does not gate publishing; `ProductQualityService` still owns that.
 */

export const PLACEHOLDER_BRANDS = ['generic', 'unbranded', 'no brand', 'none', 'n/a', 'na', 'other', 'others', 'unknown'];

export interface ProductSeoFacts {
  id: string;
  name: string;
  slug: string;
  brandName: string | null;
  hasCategory: boolean;
  hasSubcategory: boolean;
  hasAge: boolean;
  hasIdentifier: boolean;
  hasWeight: boolean;
  hasDimensions: boolean;
  hasManufacturer: boolean;
  contentSections: number;
  imageCount: number;
  imagesWithAlt: number;
  descriptionChars: number;
  shortDescriptionChars: number;
  /** Other published products sharing this exact description text. */
  descriptionDuplicates: number;
  metaTitleChars: number;
  metaDescriptionChars: number;
  metaTitleDuplicates: number;
  hasPrice: boolean;
  hasActiveVariant: boolean;
}

export type ScoreGroup = 'identity' | 'facts' | 'media' | 'content' | 'seo' | 'commerce';

export interface ScoreCheck {
  key: string;
  group: ScoreGroup;
  label: string;
  points: number;
  /** Who can fix it: staff must enter a real-world fact, or content can be drafted. */
  fixBy: 'staff-fact' | 'content' | 'media';
  fix: string;
  test: (f: ProductSeoFacts) => boolean;
}

export const SCORE_CHECKS: ScoreCheck[] = [
  // Identity: 15
  { key: 'brand', group: 'identity', label: 'Real brand', points: 6, fixBy: 'staff-fact', fix: 'Set the manufacturer brand printed on the box. "Generic" is not a brand.', test: (f) => Boolean(f.brandName) && !PLACEHOLDER_BRANDS.includes((f.brandName ?? '').trim().toLowerCase()) },
  { key: 'category', group: 'identity', label: 'Category', points: 3, fixBy: 'staff-fact', fix: 'Assign a category.', test: (f) => f.hasCategory },
  { key: 'subcategory', group: 'identity', label: 'Subcategory', points: 3, fixBy: 'staff-fact', fix: 'Assign a subcategory so the product appears on a specific listing.', test: (f) => f.hasSubcategory },
  { key: 'identifier', group: 'identity', label: 'GTIN or MPN', points: 3, fixBy: 'staff-fact', fix: 'Scan the barcode into the variant. Never type an invented number.', test: (f) => f.hasIdentifier },
  // Facts: 25
  { key: 'age', group: 'facts', label: 'Age range', points: 7, fixBy: 'staff-fact', fix: 'Enter the age range printed on the packaging.', test: (f) => f.hasAge },
  { key: 'weight', group: 'facts', label: 'Weight', points: 5, fixBy: 'staff-fact', fix: 'Weigh the packed product and enter grams on the variant.', test: (f) => f.hasWeight },
  { key: 'dimensions', group: 'facts', label: 'Dimensions', points: 5, fixBy: 'staff-fact', fix: 'Measure the packed product and enter length, width and height.', test: (f) => f.hasDimensions },
  { key: 'manufacturer', group: 'facts', label: 'Manufacturer', points: 4, fixBy: 'staff-fact', fix: 'Enter the manufacturer named on the packaging.', test: (f) => f.hasManufacturer },
  { key: 'sections', group: 'facts', label: 'Features or what is included', points: 4, fixBy: 'content', fix: 'Add key features or a "what is included" list.', test: (f) => f.contentSections > 0 },
  // Media: 20
  { key: 'image', group: 'media', label: 'At least one image', points: 6, fixBy: 'media', fix: 'Upload a product image.', test: (f) => f.imageCount >= 1 },
  { key: 'images3', group: 'media', label: 'Three or more images', points: 6, fixBy: 'media', fix: 'Add more angles: front, side, packaging, scale.', test: (f) => f.imageCount >= 3 },
  { key: 'alt', group: 'media', label: 'Alt text on every image', points: 8, fixBy: 'content', fix: 'Write alt text, or run the image alt-text job and approve its drafts.', test: (f) => f.imageCount > 0 && f.imagesWithAlt >= f.imageCount },
  // Content: 25
  { key: 'description', group: 'content', label: 'Description of 120+ characters', points: 5, fixBy: 'content', fix: 'Write a real description. A Claude draft can be requested from the product page.', test: (f) => f.descriptionChars >= 120 },
  { key: 'description300', group: 'content', label: 'Description of 300+ characters', points: 5, fixBy: 'content', fix: 'Describe what it is, who it is for and what is in the box.', test: (f) => f.descriptionChars >= 300 },
  { key: 'short', group: 'content', label: 'Short description', points: 5, fixBy: 'content', fix: 'Add the one or two line summary shown near the price.', test: (f) => f.shortDescriptionChars >= 30 },
  { key: 'unique', group: 'content', label: 'Description not shared with another product', points: 10, fixBy: 'content', fix: 'Rewrite it so it describes this product specifically.', test: (f) => f.descriptionChars > 0 && f.descriptionDuplicates === 0 },
  // SEO: 10
  { key: 'metaTitle', group: 'seo', label: 'Meta title up to 60 characters', points: 4, fixBy: 'content', fix: 'Set a meta title of 60 characters or fewer.', test: (f) => f.metaTitleChars > 0 && f.metaTitleChars <= 60 },
  { key: 'metaDescription', group: 'seo', label: 'Meta description of 50 to 160 characters', points: 4, fixBy: 'content', fix: 'Set a meta description between 50 and 160 characters.', test: (f) => f.metaDescriptionChars >= 50 && f.metaDescriptionChars <= 160 },
  { key: 'metaTitleUnique', group: 'seo', label: 'Meta title not shared with another product', points: 2, fixBy: 'content', fix: 'Give this product its own meta title.', test: (f) => f.metaTitleChars === 0 || f.metaTitleDuplicates === 0 },
  // Commerce: 5
  { key: 'price', group: 'commerce', label: 'Price set', points: 3, fixBy: 'staff-fact', fix: 'Set a selling price.', test: (f) => f.hasPrice },
  { key: 'variant', group: 'commerce', label: 'An active variant', points: 2, fixBy: 'staff-fact', fix: 'Activate at least one variant.', test: (f) => f.hasActiveVariant },
];

export const SCORE_TOTAL = SCORE_CHECKS.reduce((sum, c) => sum + c.points, 0);

export type ScoreBand = 'excellent' | 'good' | 'needs_work' | 'poor';

export interface ProductSeoScore {
  id: string;
  name: string;
  slug: string;
  score: number;
  band: ScoreBand;
  failed: Array<{ key: string; group: ScoreGroup; label: string; points: number; fixBy: ScoreCheck['fixBy']; fix: string }>;
}

export function bandFor(score: number): ScoreBand {
  if (score >= 85) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'needs_work';
  return 'poor';
}

export function scoreProduct(f: ProductSeoFacts): ProductSeoScore {
  let earned = 0;
  const failed: ProductSeoScore['failed'] = [];
  for (const c of SCORE_CHECKS) {
    if (c.test(f)) earned += c.points;
    else failed.push({ key: c.key, group: c.group, label: c.label, points: c.points, fixBy: c.fixBy, fix: c.fix });
  }
  const score = Math.round((earned / SCORE_TOTAL) * 100);
  return { id: f.id, name: f.name, slug: f.slug, score, band: bandFor(score), failed };
}

export interface ScoreSummary {
  products: number;
  average: number;
  bands: Record<ScoreBand, number>;
  /** How many products fail each check, most common first. */
  checks: Array<{ key: string; group: ScoreGroup; label: string; points: number; fixBy: ScoreCheck['fixBy']; failing: number }>;
}

export function summarise(scores: ProductSeoScore[]): ScoreSummary {
  const bands: Record<ScoreBand, number> = { excellent: 0, good: 0, needs_work: 0, poor: 0 };
  const failing = new Map<string, number>();
  let total = 0;
  for (const s of scores) {
    bands[s.band] += 1;
    total += s.score;
    for (const f of s.failed) failing.set(f.key, (failing.get(f.key) ?? 0) + 1);
  }
  return {
    products: scores.length,
    average: scores.length ? Math.round(total / scores.length) : 0,
    bands,
    checks: SCORE_CHECKS.map((c) => ({ key: c.key, group: c.group, label: c.label, points: c.points, fixBy: c.fixBy, failing: failing.get(c.key) ?? 0 })).sort(
      (a, b) => b.failing - a.failing,
    ),
  };
}
