/**
 * SINGLE SOURCE OF TRUTH — Section Image Specifications
 *
 * All dimensions are derived from the actual storefront component audit:
 *   - BannerCard hero:    aspect-square sm:aspect-[16/9] md:aspect-[21/9] lg:aspect-[5/2]
 *   - BannerCard default: aspect-[21/9]
 *   - BannerGrid items:   aspect-[4/3] md:aspect-[16/10]
 *   - CategoryCard image: aspect-[4/3] 50vw mobile / 25vw desktop
 *   - AdventurePosterCard: aspect-ratio 3/4, portrait
 *   - TrustedBrandsJunction: logo 140×48px, card 220×190px
 *
 * This file drives:
 *  - Admin type picker (icon, label, description, tags)
 *  - Image guide panel (spec, safe-area diagram, AI prompt)
 *  - Upload validation hints (min dimensions, max file size)
 */

export type ImageRequirement = 'required' | 'optional' | 'not_required';

export interface DimensionSpec {
  /** Recommended output pixel width */
  width: number;
  /** Recommended output pixel height */
  height: number;
  /** Human-readable aspect ratio e.g. "21:9" */
  aspectLabel: string;
  /** CSS aspect-ratio value e.g. "21/9" */
  aspectRatio: string;
  /** Minimum acceptable pixel width (warn below this) */
  minWidth: number;
  /** Minimum acceptable pixel height (warn below this) */
  minHeight: number;
  /** Maximum acceptable file size in MB (warn above this) */
  maxFileSizeMB: number;
  /** Accepted file formats */
  formats: string[];
}

export interface SectionImageSpec {
  type: string;
  /** Emoji shown in the type picker card */
  icon: string;
  /** Human-readable section name */
  label: string;
  /** One-sentence description of what this section does on the storefront */
  description: string;
  /** Whether items in this section type need custom images */
  imageRequired: ImageRequirement;
  /** What a single item is called (shown in item form) */
  itemLabel: string;
  /**
   * Desktop image spec. null if no custom images needed.
   * Based on the actual component's container aspect ratio.
   */
  desktop: DimensionSpec | null;
  /**
   * Mobile image spec. null if same as desktop or no images needed.
   * Only populate when mobile layout differs significantly.
   */
  mobile: DimensionSpec | null;
  /**
   * Plain-English guidance about which parts of the image are safe
   * for text overlays, CTAs, and the main subject.
   */
  safeAreaNote: string;
  /** Guidance on what copy/content to put in the section */
  contentGuidance: string;
  /**
   * AI image prompt template. Use {{SECTION_NAME}} and {{SECTION_TITLE}}
   * as placeholders. null for types that use product/brand images only.
   * The prompt generator replaces placeholders with real values at runtime —
   * NO external AI API call is made.
   */
  aiPromptTemplate: string | null;
  /** Short tags used for filtering in the type picker */
  tags: string[];
}

// ---------------------------------------------------------------------------
// Spec definitions — one per SECTION_TYPE value
// ---------------------------------------------------------------------------

export const SECTION_IMAGE_SPECS: SectionImageSpec[] = [
  // ─── HERO_BANNER ──────────────────────────────────────────────────────────
  {
    type: 'HERO_BANNER',
    icon: '🎯',
    label: 'Hero Banner',
    description: 'Full-width above-the-fold hero with headline, subtitle, and CTA buttons.',
    imageRequired: 'required',
    itemLabel: 'slide',
    desktop: {
      width: 2500,
      height: 1000,
      aspectLabel: '5:2',
      aspectRatio: '5/2',
      minWidth: 1920,
      minHeight: 768,
      maxFileSizeMB: 2,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 800,
      height: 800,
      aspectLabel: '1:1',
      aspectRatio: '1/1',
      minWidth: 600,
      minHeight: 600,
      maxFileSizeMB: 1,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'Keep the main subject and text overlays in the centre-right two-thirds of the image. The left third is typically covered by a text/CTA panel on desktop. On mobile the full image is visible at 1:1; avoid placing important detail near the edges.',
    contentGuidance:
      'Use for the page\'s primary promotional message — a seasonal sale, a new collection launch, or a flagship campaign. Limit to 2–3 slides to avoid carousel fatigue. Each slide needs a headline (≤40 chars), subtitle (≤80 chars), and one primary CTA.',
    aiPromptTemplate:
      'Wide lifestyle product banner for an Indian toy store, {{SECTION_TITLE}}, cheerful warm color palette, modern clean composition. Main subject (children playing with colourful toys) occupies the right two-thirds; the left third has a light/neutral area suitable for white text overlay. Photorealistic, high resolution, 5:2 aspect ratio, no text baked into the image.',
    tags: ['hero', 'banner', 'full-width', 'homepage', 'flagship'],
  },

  // ─── IMAGE_CARD_CAROUSEL ──────────────────────────────────────────────────
  {
    type: 'IMAGE_CARD_CAROUSEL',
    icon: '🖼️',
    label: 'Image Card Carousel',
    description: 'Horizontally scrollable row of large image cards with optional text overlay.',
    imageRequired: 'required',
    itemLabel: 'card',
    desktop: {
      width: 1680,
      height: 720,
      aspectLabel: '21:9',
      aspectRatio: '21/9',
      minWidth: 1200,
      minHeight: 514,
      maxFileSizeMB: 1.5,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 800,
      height: 343,
      aspectLabel: '21:9',
      aspectRatio: '21/9',
      minWidth: 600,
      minHeight: 257,
      maxFileSizeMB: 0.8,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'Images render at 21:9 on all screen sizes. Keep the focal point centred. Any text overlay is applied on top by the storefront renderer — do not bake in headline text. Allow 15 % padding around the edges for safe framing.',
    contentGuidance:
      'Best for curated editorial collections, seasonal themes, or category spotlights (e.g. "Outdoor Toys", "STEM Picks"). Aim for 3–6 cards. Each card should have a title and a destination link.',
    aiPromptTemplate:
      'Panoramic 21:9 lifestyle image for an Indian toy store section "{{SECTION_TITLE}}", cheerful children playing, warm natural light, {{SECTION_NAME}} theme, colourful toys, clean modern composition, no text overlays, photorealistic.',
    tags: ['carousel', 'image', 'editorial', 'collection'],
  },

  // ─── CATEGORY_CAROUSEL ────────────────────────────────────────────────────
  {
    type: 'CATEGORY_CAROUSEL',
    icon: '🗂️',
    label: 'Category Carousel',
    description: 'Compact scrollable row of category chips with thumbnail images.',
    imageRequired: 'optional',
    itemLabel: 'category',
    desktop: {
      width: 800,
      height: 600,
      aspectLabel: '4:3',
      aspectRatio: '4/3',
      minWidth: 400,
      minHeight: 300,
      maxFileSizeMB: 0.5,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: null, // same as desktop
    safeAreaNote:
      'Category images render at 4:3. The subject (toy/product silhouette) should be centred with a clean or gradient background. Text overlays the bottom portion — avoid placing key details in the lower 25 % of the image.',
    contentGuidance:
      'Usually auto-populated from the category database. Add a custom section if you want to hand-pick a subset of categories for a themed landing (e.g. "Back to School"). Each item links to a category page.',
    aiPromptTemplate:
      'Clean product category thumbnail, {{SECTION_NAME}}, single toy item or group centred on a soft pastel or white background, 4:3 aspect ratio, no text, bright cheerful lighting, flat-lay or 3/4 angle, high resolution.',
    tags: ['category', 'browse', 'taxonomy'],
  },

  // ─── COLLECTION_CAROUSEL ──────────────────────────────────────────────────
  {
    type: 'COLLECTION_CAROUSEL',
    icon: '📦',
    label: 'Collection Carousel',
    description: 'Editorial grid of curated product collections with a large lead card.',
    imageRequired: 'optional',
    itemLabel: 'collection',
    desktop: {
      width: 1280,
      height: 720,
      aspectLabel: '16:9',
      aspectRatio: '16/9',
      minWidth: 800,
      minHeight: 450,
      maxFileSizeMB: 1,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 80,
      height: 80,
      aspectLabel: '1:1',
      aspectRatio: '1/1',
      minWidth: 80,
      minHeight: 80,
      maxFileSizeMB: 0.1,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'The lead collection card renders at 16:9 and fills the left two-thirds of the grid. Supporting collections show only as 80×80 px thumbnails — use square crops. Keep the lead card subject in the centre-left for visual balance.',
    contentGuidance:
      'Highlight 3–5 hand-picked collections (e.g. "Gifting Under ₹500", "Summer Essentials"). The first item becomes the large featured card. Each collection should map to a collection page slug.',
    aiPromptTemplate:
      'Editorial flatlay collection image, {{SECTION_TITLE}}, assorted Indian toys and gifts arranged on a warm wooden surface, natural light, 16:9 wide composition, no text, clean background, photorealistic.',
    tags: ['collection', 'curated', 'editorial', 'gift'],
  },

  // ─── BRAND_CAROUSEL ───────────────────────────────────────────────────────
  {
    type: 'BRAND_CAROUSEL',
    icon: '🏷️',
    label: 'Brand Carousel',
    description: 'Horizontal marquee or grid of brand logos linking to brand pages.',
    imageRequired: 'optional',
    itemLabel: 'brand logo',
    desktop: {
      width: 420,
      height: 144,
      aspectLabel: '~3:1',
      aspectRatio: '3/1',
      minWidth: 140,
      minHeight: 48,
      maxFileSizeMB: 0.2,
      formats: ['PNG', 'WebP', 'SVG'],
    },
    mobile: null, // same format, scaled down
    safeAreaNote:
      'Brand logo cards are 220×190 px containers; logos are displayed at 140×48 px (max-height 48 px). Upload a transparent PNG or WebP with the logo centred, no background. The logo must be legible at 140 px wide.',
    contentGuidance:
      'Use to showcase trusted or featured toy brands (e.g. LEGO, Fisher-Price, Funskool). Usually 6–12 logos. Each item links to the brand\'s product listing page. No headline text overlay needed.',
    aiPromptTemplate: null, // logos must be real brand assets — no AI generation
    tags: ['brand', 'logo', 'partner', 'trusted'],
  },

  // ─── PRODUCT_CAROUSEL ─────────────────────────────────────────────────────
  {
    type: 'PRODUCT_CAROUSEL',
    icon: '🧸',
    label: 'Product Carousel',
    description: 'Auto-populated horizontal scroll of product cards from a chosen query or collection.',
    imageRequired: 'not_required',
    itemLabel: 'product rule',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Product images come from the product database — no custom images needed. Configure the source (category, collection, brand, tag) and the carousel renders automatically. Add a section title like "Best Sellers" or "New Arrivals" to guide shoppers.',
    aiPromptTemplate: null,
    tags: ['product', 'automatic', 'bestseller', 'carousel'],
  },

  // ─── SHOP_BY_AGE ──────────────────────────────────────────────────────────
  {
    type: 'SHOP_BY_AGE',
    icon: '👶',
    label: 'Shop by Age',
    description: 'Age-group navigation tiles (0–2, 3–5, 6–8 …) linking to age-filtered product pages.',
    imageRequired: 'not_required',
    itemLabel: 'age group',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Age group tiles render as emoji + label cards — no custom images needed. The items are auto-loaded from the age-group discovery dimension database. Set a section title like "Shop by Age" and an optional subtitle.',
    aiPromptTemplate: null,
    tags: ['age', 'discovery', 'navigation', 'filter'],
  },

  // ─── SHOP_BY_GENDER ───────────────────────────────────────────────────────
  {
    type: 'SHOP_BY_GENDER',
    icon: '👧',
    label: 'Shop by Gender',
    description: 'Gender-based navigation tiles (Girls, Boys, Gender-Neutral) for filtered browsing.',
    imageRequired: 'not_required',
    itemLabel: 'gender tile',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Icon/text navigation tiles — no images needed. Usually includes "For Girls", "For Boys", and "Gender-Neutral". Each tile links to a filtered product search. Keep the section title short.',
    aiPromptTemplate: null,
    tags: ['gender', 'discovery', 'navigation', 'filter'],
  },

  // ─── SHOP_BY_OCCASION ─────────────────────────────────────────────────────
  {
    type: 'SHOP_BY_OCCASION',
    icon: '🎉',
    label: 'Shop by Occasion',
    description: 'Occasion navigation chips (Birthday, Diwali, Christmas …) for gifting browse.',
    imageRequired: 'not_required',
    itemLabel: 'occasion chip',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Emoji + label chips — no custom images. Occasions come from the discovery dimension database. Useful near gifting seasons. Add a subtitle like "Find the perfect gift" to set context.',
    aiPromptTemplate: null,
    tags: ['occasion', 'gifting', 'discovery', 'navigation'],
  },

  // ─── PROMO_BANNER ─────────────────────────────────────────────────────────
  {
    type: 'PROMO_BANNER',
    icon: '💸',
    label: 'Promo Banner',
    description: 'Sale or discount promotional banner with offer tag, countdown, or badge overlay.',
    imageRequired: 'required',
    itemLabel: 'banner',
    desktop: {
      width: 1680,
      height: 720,
      aspectLabel: '21:9',
      aspectRatio: '21/9',
      minWidth: 1200,
      minHeight: 514,
      maxFileSizeMB: 1.5,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 800,
      height: 450,
      aspectLabel: '16:9',
      aspectRatio: '16/9',
      minWidth: 600,
      minHeight: 338,
      maxFileSizeMB: 0.8,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'The storefront overlays offer badges, countdown timers, and CTA buttons on top of the image. Keep the top-left and bottom areas clear of important content. Place product imagery centre-right; the left third and top-left corner are used by text overlays.',
    contentGuidance:
      'Use for time-limited sales, flash deals, or discount campaigns (e.g. "Diwali Sale — Up to 50% Off"). Include an offer tag in the item badge field (e.g. "⚡ 48-hr sale"). Set startAt/endAt on the section to auto-show/hide.',
    aiPromptTemplate:
      'Bold promotional sale banner for an Indian toy store, {{SECTION_TITLE}}, colourful toys piled attractively, festive celebratory mood, warm orange-yellow palette, product-heavy centre-right composition, clean white/light left area for text overlay, 21:9 wide format, photorealistic, no text baked into image.',
    tags: ['promo', 'sale', 'discount', 'offer', 'campaign'],
  },

  // ─── EDITORIAL_BANNER ─────────────────────────────────────────────────────
  {
    type: 'EDITORIAL_BANNER',
    icon: '🎨',
    label: 'Editorial Banner',
    description: 'Row of tall portrait poster cards for adventure/campaign themes (like "Choose Your Adventure").',
    imageRequired: 'required',
    itemLabel: 'poster',
    desktop: {
      width: 600,
      height: 800,
      aspectLabel: '3:4',
      aspectRatio: '3/4',
      minWidth: 450,
      minHeight: 600,
      maxFileSizeMB: 1,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 400,
      height: 533,
      aspectLabel: '3:4',
      aspectRatio: '3/4',
      minWidth: 300,
      minHeight: 400,
      maxFileSizeMB: 0.6,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'Portrait 3:4 poster cards. Desktop shows 5 cards in a row; the centre card is slightly scaled up (1.08×). Mobile shows as a horizontal scroll. Keep the primary subject and headline clear-zone in the top-centre 60 % of the image. The bottom 30 % typically shows a text/label overlay.',
    contentGuidance:
      'Best for campaign themes — e.g. "Space Explorer", "Budding Artist", "Future Engineer". Plan 4–6 posters per section. Each poster should have a distinctive mood/colour theme. Title text is overlaid by the renderer — do not bake it in.',
    aiPromptTemplate:
      'Vertical 3:4 editorial poster for an Indian toy store campaign "{{SECTION_NAME}}", theme: {{SECTION_TITLE}}, dramatic lifestyle photograph of a child engaged in imaginative play, rich saturated colours, cinematic lighting, clean subject with simple background gradient, portrait format, no text baked into the image, high resolution.',
    tags: ['editorial', 'campaign', 'poster', 'adventure', 'lifestyle'],
  },

  // ─── PRODUCT_GRID ─────────────────────────────────────────────────────────
  {
    type: 'PRODUCT_GRID',
    icon: '🔲',
    label: 'Product Grid',
    description: 'Static multi-column product grid (2–4 columns) from a curated product list.',
    imageRequired: 'not_required',
    itemLabel: 'product',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Products come from the product database — no custom images. Pin specific products by pasting their UUIDs into the item destination field. Good for "Staff Picks", "Editor\'s Selection", or seasonal gift guides.',
    aiPromptTemplate: null,
    tags: ['product', 'grid', 'curated', 'picks'],
  },

  // ─── TRENDING_PRODUCTS ────────────────────────────────────────────────────
  {
    type: 'TRENDING_PRODUCTS',
    icon: '🔥',
    label: 'Trending Products',
    description: 'Auto-ranked product rail showing items with high recent view or purchase velocity.',
    imageRequired: 'not_required',
    itemLabel: 'product rule',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Fully automatic — the algorithm picks and ranks products in real time. No items to configure. Set a section title (e.g. "What\'s Hot Right Now") and choose a placement. The section self-updates without manual curation.',
    aiPromptTemplate: null,
    tags: ['trending', 'automatic', 'product', 'popular'],
  },

  // ─── FLASH_SALE ───────────────────────────────────────────────────────────
  {
    type: 'FLASH_SALE',
    icon: '⚡',
    label: 'Flash Sale',
    description: 'Time-limited sale section with countdown timer, promo banner, and discounted products.',
    imageRequired: 'optional',
    itemLabel: 'banner',
    desktop: {
      width: 1280,
      height: 480,
      aspectLabel: '8:3',
      aspectRatio: '8/3',
      minWidth: 800,
      minHeight: 300,
      maxFileSizeMB: 1,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    mobile: {
      width: 800,
      height: 400,
      aspectLabel: '2:1',
      aspectRatio: '2/1',
      minWidth: 600,
      minHeight: 300,
      maxFileSizeMB: 0.8,
      formats: ['JPG', 'WebP', 'PNG'],
    },
    safeAreaNote:
      'A countdown timer is overlaid on the top of the banner; keep the top 20 % of the image clear of important content. Product images come from the database — the optional banner image acts as a header graphic above the product list.',
    contentGuidance:
      'The section auto-shows/hides based on startAt/endAt. Add a banner image as the first item (optional) for a branded header. List specific products to discount by adding them as items with destination type "product". Set startAt/endAt to define the sale window.',
    aiPromptTemplate:
      'Flash sale promotional banner for an Indian toy store, lightning bolt motif, electric blue and yellow colour scheme, toys shown with discount tags, energetic dynamic composition, 8:3 wide aspect ratio, no text baked in, photorealistic.',
    tags: ['flash', 'sale', 'countdown', 'timer', 'deal'],
  },

  // ─── RECOMMENDED_PRODUCTS ─────────────────────────────────────────────────
  {
    type: 'RECOMMENDED_PRODUCTS',
    icon: '✨',
    label: 'Recommended Products',
    description: 'Personalised "you might also like" product rail driven by browsing history or ML.',
    imageRequired: 'not_required',
    itemLabel: 'product rule',
    desktop: null,
    mobile: null,
    safeAreaNote: '',
    contentGuidance:
      'Fully automatic — personalisation engine selects products per visitor. No items to configure. Usually placed below product detail sections or at the bottom of the homepage. Set a title like "Recommended For You" and choose the placement.',
    aiPromptTemplate: null,
    tags: ['recommended', 'personalised', 'automatic', 'ai', 'product'],
  },
];

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

/** Get the spec for a given SECTION_TYPE value. Returns undefined if not found. */
export function getSectionSpec(type: string): SectionImageSpec | undefined {
  return SECTION_IMAGE_SPECS.find((s) => s.type === type);
}

/**
 * Generate a ready-to-use AI image prompt for a section.
 * Replaces {{SECTION_NAME}} and {{SECTION_TITLE}} placeholders.
 * Returns null if the section type has no AI prompt template.
 *
 * This runs entirely in the browser — no AI API call is made.
 */
export function generateAiPrompt(
  type: string,
  sectionName: string,
  sectionTitle?: string,
): string | null {
  const spec = getSectionSpec(type);
  if (!spec?.aiPromptTemplate) return null;
  return spec.aiPromptTemplate
    .replace(/\{\{SECTION_NAME\}\}/g, sectionName || 'Khilona Junction')
    .replace(/\{\{SECTION_TITLE\}\}/g, sectionTitle || sectionName || 'featured section');
}

/**
 * Format a DimensionSpec into a compact copyable spec string.
 * e.g. "2500 × 1000 px (5:2) · Min 1920 × 768 · Max 2 MB · JPG / WebP / PNG"
 */
export function formatSpec(spec: DimensionSpec): string {
  return [
    `${spec.width} × ${spec.height} px (${spec.aspectLabel})`,
    `Min ${spec.minWidth} × ${spec.minHeight} px`,
    `Max ${spec.maxFileSizeMB} MB`,
    spec.formats.join(' / '),
  ].join(' · ');
}

/**
 * Returns true if the given image dimensions meet the minimum spec.
 */
export function dimensionsMeetSpec(
  spec: DimensionSpec,
  actualWidth: number,
  actualHeight: number,
): boolean {
  return actualWidth >= spec.minWidth && actualHeight >= spec.minHeight;
}
