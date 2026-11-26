/**
 * Enterprise SEO Engine — Web Layer
 *
 * Central metadata factory for every public page type.
 * All generateMetadata() functions MUST use this — never construct metadata manually.
 *
 * Priority: database override → entity fields → SEO template → smart fallback
 *
 * Indexation policy (see `NOINDEX_CAPABLE` below):
 *   - Product and category pages are ALWAYS indexable. No caller can noindex
 *     them, by type. A stored `robots` value on a product is accepted for
 *     admin visibility but never forwarded.
 *   - Search results and utility pages (wishlist, compare, personalised
 *     collections) are ALWAYS noindex.
 *   - Listing pages that can be legitimately empty or thin — brand, explore
 *     dimension, collection — are indexable only when they carry enough
 *     products to be a useful result (`isThinListing`). A thin page is
 *     `noindex,follow`: it keeps passing link equity and flips back to
 *     indexable automatically once the catalogue fills it.
 */
import type { Metadata } from 'next';
import { absoluteUrl, getSiteUrl } from './format';
import { BRAND_LOGO_PATHS } from './brand-logo';

const SITE_URL = getSiteUrl();
export const SITE_NAME = 'Khilona Junction';
const SITE_DESCRIPTION =
  "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.";
// `/og-image.png` never existed in /public (confirmed live: no og:image on the
// homepage, blog, about, contact and policies). The brand logo does.
const DEFAULT_OG_IMAGE = `${SITE_URL}${BRAND_LOGO_PATHS.ogImage}`;

/** Google truncates titles around this pixel-equivalent character count. */
export const MAX_TITLE_LENGTH = 60;
/**
 * Longest title WITH the brand suffix. Above this the suffix is dropped first;
 * only then is the remaining text shortened, at a word boundary. Was 65 until
 * Nov 2026; the SEO brief sets 60 so the whole title shows in mobile results.
 */
export const MAX_BRANDED_TITLE_LENGTH = MAX_TITLE_LENGTH;
export const MAX_DESCRIPTION_LENGTH = 160;

/**
 * A listing page with fewer products than this is not a useful search result
 * and is served `noindex,follow` until the catalogue fills it. Confirmed live
 * (Sept 2026): every interest/occasion/trending dimension and 15 of 17 brand
 * pages carried zero products while sitting in the sitemap at priority 0.7–0.8.
 */
export const MIN_INDEXABLE_PRODUCTS = 3;

export function isThinListing(productCount: number | null | undefined): boolean {
  return (productCount ?? 0) < MIN_INDEXABLE_PRODUCTS;
}

// ─── Type Definitions ────────────────────────────────────────────────────────

export type SeoPageType =
  | 'homepage'
  | 'product'
  | 'category'
  | 'subcategory'
  | 'brand'
  | 'collection'
  | 'blog'
  | 'page'
  | 'policy'
  | 'search'
  | 'explore'
  | 'gift-finder'
  | 'campaign'
  | 'landing'
  | 'utility';

/**
 * Page types that may be served `noindex`. Anything not listed here is
 * indexable no matter what a caller passes — a product or category can never
 * be removed from search by a stray flag.
 */
const NOINDEX_CAPABLE: ReadonlySet<SeoPageType> = new Set<SeoPageType>([
  'search',
  'utility',
  'brand',
  'collection',
  'explore',
  'subcategory',
]);

/** Page types that are noindex unconditionally. */
const ALWAYS_NOINDEX: ReadonlySet<SeoPageType> = new Set<SeoPageType>(['search', 'utility']);

export interface SeoContext {
  /** Entity type for template matching */
  pageType: SeoPageType;
  /** Override title (from entity or override table) */
  title?: string | null;
  /** Override description */
  description?: string | null;
  /** Canonical path — will be made absolute */
  canonicalPath?: string | null;
  /** OG image URL (absolute or relative) */
  ogImageUrl?: string | null;
  /**
   * `false` requests `noindex,follow`. Honoured ONLY for page types in
   * NOINDEX_CAPABLE; ignored (and therefore harmless) everywhere else.
   */
  indexable?: boolean;
  /**
   * True when this response is a sort/filter/price view of a listing. Such a
   * view is served `noindex,follow` on ANY page type: the listing's own clean
   * URL stays indexable (a category can still never be noindexed), but its
   * parameter variants never compete with it. Pagination is not a facet.
   */
  facetView?: boolean;
  /** Extra OpenGraph fields */
  og?: {
    title?: string | null;
    description?: string | null;
    type?: 'website' | 'article' | 'product';
    publishedAt?: string | null;
    updatedAt?: string | null;
    authorName?: string | null;
    section?: string | null;
  };
  /** Twitter card extras */
  twitter?: {
    card?: string | null;
    title?: string | null;
    description?: string | null;
    image?: string | null;
  };
  /** Keywords (comma-separated) */
  keywords?: string | null;
  /** Language */
  lang?: string;
}

// ─── Template definitions ────────────────────────────────────────────────────
//
// Title patterns follow what actually ranks on google.co.in for Indian toy
// queries (Sept 2026 SERP research): "Buy {X} Online in India", "{X} for
// Kids", "Toys for {age}", "Toys Under ₹{n}". Every template reads as a
// complete title; normalizeSiteTitle() adds the site name exactly once.

const TEMPLATES: Record<SeoPageType, { title: string; description: string }> = {
  homepage: {
    title: `Buy Toys Online in India | ${SITE_NAME}`,
    description: SITE_DESCRIPTION,
  },
  product: {
    title: `{{name}} | ${SITE_NAME}`,
    description: `Buy {{name}} online at ₹{{price}}{{brandClause}}{{ageClause}}. Safe, quality toys with fast delivery across India and easy 7-day returns.`,
  },
  category: {
    title: `Buy {{toyPhrase}} Online in India | ${SITE_NAME}`,
    description: `Shop {{toyPhrase}} online at ${SITE_NAME}{{countClause}}. Safe, quality-checked toys for Indian families with fast delivery across India and easy returns.`,
  },
  subcategory: {
    // The parent category name already carries the head term ("Diecast
    // Toys › Race Cars"), so the subcategory keeps its plain name.
    title: `{{name}} – Buy Online | {{category}} | ${SITE_NAME}`,
    description: `Shop {{name}} in our {{category}} range at ${SITE_NAME}{{countClause}}. Quality toys for kids with fast delivery across India.`,
  },
  brand: {
    title: `{{name}} Toys Online in India | ${SITE_NAME}`,
    description: `Shop genuine {{name}} toys at ${SITE_NAME}{{countClause}}. Quality-checked products with fast delivery across India and easy returns.`,
  },
  collection: {
    title: `{{name}} | Toys for Kids | ${SITE_NAME}`,
    description: `Discover our {{name}} collection — expertly selected toys for joyful play, delivered across India.`,
  },
  blog: {
    title: `{{title}} | ${SITE_NAME} Blog`,
    description: `{{excerpt}}`,
  },
  page: {
    title: `{{title}} | ${SITE_NAME}`,
    description: `{{description}}`,
  },
  policy: {
    title: `{{title}} | ${SITE_NAME}`,
    description: `Read the ${SITE_NAME} {{title}}.`,
  },
  search: {
    title: `Search: "{{query}}" | ${SITE_NAME}`,
    description: `Search results for "{{query}}" at ${SITE_NAME}.`,
  },
  explore: {
    title: `{{exploreTitle}} | ${SITE_NAME}`,
    description: `{{exploreDescription}}`,
  },
  'gift-finder': {
    title: `AI Gift Finder | ${SITE_NAME}`,
    description: `Find the perfect toy gift with our AI-powered gift finder. Personalised recommendations for every child.`,
  },
  campaign: {
    title: `{{name}} | ${SITE_NAME}`,
    description: `{{description}}`,
  },
  landing: {
    title: `{{name}} | ${SITE_NAME}`,
    description: `{{description}}`,
  },
  utility: {
    title: `{{title}} | ${SITE_NAME}`,
    description: `{{description}}`,
  },
};

// ─── Template interpolation ───────────────────────────────────────────────────

function interpolate(
  template: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v != null ? String(v) : '';
  });
}

// ─── Naming helpers ───────────────────────────────────────────────────────────

/** Collapses whitespace and strips the trailing spaces some category names carry. */
export function cleanName(name: string | null | undefined): string {
  return (name ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * "Diecast Toys" stays "Diecast Toys"; "Arts & Crafts" becomes
 * "Arts & Crafts Toys"; "Puzzles & Games" stays as is. Prevents the
 * "Soft Toys Toys" double-up the old `{{name}} Toys` template produced,
 * while still attaching the head term to names that lack one.
 */
export function toyPhrase(rawName: string | null | undefined): string {
  const name = cleanName(rawName);
  if (!name) return 'Toys';
  if (/\b(toy|toys|game|games|puzzle|puzzles|play|playset|craft|crafts|collectible|collectibles|blocks|figures|dolls|rc|cars|trucks|bikes|vehicles|models|kits|sets)\b/i.test(name)) {
    return name;
  }
  return `${name} Toys`;
}

/**
 * Product ages are stored in MONTHS. The old product template interpolated
 * them raw ("ages 36-60"). Returns a human range or '' when unknown.
 */
export function formatAgeRangeMonths(
  ageMin: number | null | undefined,
  ageMax: number | null | undefined,
): string {
  const hasMin = typeof ageMin === 'number' && Number.isFinite(ageMin);
  const hasMax = typeof ageMax === 'number' && Number.isFinite(ageMax);
  if (!hasMin && !hasMax) return '';
  const toLabel = (months: number) =>
    months < 24 ? `${months} months` : `${Math.round(months / 12)} years`;
  if (hasMin && hasMax) {
    const min = ageMin as number;
    const max = ageMax as number;
    if (max < 24) return `${min}–${max} months`;
    if (min < 24 && max >= 24) return `${toLabel(min)} to ${toLabel(max)}`;
    return `${Math.round(min / 12)}–${Math.round(max / 12)} years`;
  }
  if (hasMin) return `${toLabel(ageMin as number)} and up`;
  return `up to ${toLabel(ageMax as number)}`;
}

function countClause(count: number | null | undefined): string {
  if (!count || count < MIN_INDEXABLE_PRODUCTS) return '';
  return ` — ${count.toLocaleString('en-IN')} products`;
}

// ─── Title normalization ──────────────────────────────────────────────────────

/**
 * Ensures the document <title> carries the site name exactly once. Callers
 * pair this with `title: { absolute: ... }` so the root layout's
 * `%s | Khilona Junction` template never re-applies.
 */
/** " | Khilona Junction", " - Khilona Junction", " – Khilona Junction Blog" at the end of a title. */
const BRAND_SUFFIX_RE = new RegExp(`\\s*[|\\-–—:]\\s*${SITE_NAME}(\\s+Blog)?\\s*$`, 'i');
/** Words and marks a shortened title must not end on. */
const DANGLING_TAIL_RE = /(\s+(and|or|for|with|of|the|a|an|in|on|to|by|from|at|&|\+|\||-|–|—))+$/i;

/**
 * Shortens text to at most `max` characters at a word boundary — never
 * mid-word, never ending on a connector ("… for", "… &", "… –").
 */
export function truncateAtWord(text: string, max = MAX_TITLE_LENGTH): string {
  const clean = cleanName(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(' ');
  const head = lastSpace > 0 ? cut.slice(0, lastSpace) : clean.slice(0, max);
  return head
    .replace(DANGLING_TAIL_RE, '')
    .replace(/[\s,;:|\-–—&+(]+$/, '')
    .trim();
}

/**
 * Puts " – Page N" before the brand suffix rather than after it:
 * "RC Toys | Khilona Junction" → "RC Toys – Page 2 | Khilona Junction".
 */
export function withPageSuffix(title: string, page: number): string {
  if (page <= 1) return title;
  const suffix = ` – Page ${page}`;
  const match = BRAND_SUFFIX_RE.exec(title);
  if (!match) return `${title}${suffix}`;
  return `${title.slice(0, match.index)}${suffix}${title.slice(match.index)}`;
}

/**
 * The final title rule, applied to every page by buildMetadata():
 *  1. Add " | Khilona Junction" when the result fits MAX_BRANDED_TITLE_LENGTH.
 *  2. Too long with the suffix → drop the suffix, keep the specific part
 *     (a stored title that already carries the suffix loses it the same way).
 *  3. Still too long → shorten at a word boundary, never mid-word.
 * A title that LEADS with the brand (the homepage) is left as written.
 */
export function normalizeSiteTitle(rawTitle: string): string {
  const trimmed = cleanName(rawTitle);
  if (!trimmed) return SITE_NAME;
  const mentionsBrand = (t: string) => t.toLowerCase().includes(SITE_NAME.toLowerCase());
  if (trimmed.length <= MAX_BRANDED_TITLE_LENGTH && mentionsBrand(trimmed)) return trimmed;
  const unbranded = cleanName(trimmed.replace(BRAND_SUFFIX_RE, '')) || SITE_NAME;
  if (!mentionsBrand(unbranded)) {
    const branded = `${unbranded} | ${SITE_NAME}`;
    if (branded.length <= MAX_BRANDED_TITLE_LENGTH) return branded;
  }
  return truncateAtWord(unbranded, MAX_TITLE_LENGTH);
}

/** Trims a description at a word boundary so it never ends mid-word. */
export function clampDescription(text: string, max = MAX_DESCRIPTION_LENGTH): string {
  const clean = cleanName(text).replace(/<[^>]+>/g, '');
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\-–—]$/, '')}…`;
}

// ─── Canonical validation ──────────────────────────────────────────────────────

const PLACEHOLDER_HOSTNAMES = new Set([
  'example.com',
  'www.example.com',
  'example.in',
  'www.example.in',
  'example.org',
  'www.example.org',
  'example.net',
  'www.example.net',
  'localhost',
  'test.com',
  'www.test.com',
]);

function stripTrailingSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

/**
 * Validates a stored canonicalUrl override (e.g. product.canonicalUrl) against
 * the production domain and the entity's own correct route, falling back to
 * the generated canonical whenever the override is missing, malformed, on a
 * placeholder/foreign domain, or pointing at the wrong path. Confirmed live:
 * stored overrides included `https://www.example.in/products/...` and a path
 * missing the `/products/` segment.
 *
 * Never falls back to the homepage; never invents a redirect.
 */
export function resolveCanonical(
  overrideUrl: string | null | undefined,
  fallbackPath: string,
): string {
  const fallbackUrl = absoluteUrl(fallbackPath);
  if (!overrideUrl?.trim()) return fallbackUrl;

  let parsed: URL;
  try {
    parsed = new URL(overrideUrl.startsWith('http') ? overrideUrl : absoluteUrl(overrideUrl));
  } catch {
    return fallbackUrl;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (PLACEHOLDER_HOSTNAMES.has(hostname)) return fallbackUrl;

  const productionHost = new URL(SITE_URL).hostname.toLowerCase().replace(/^www\./, '');
  if (hostname.replace(/^www\./, '') !== productionHost) return fallbackUrl;

  const fallbackPathname = stripTrailingSlash(new URL(fallbackUrl).pathname);
  if (stripTrailingSlash(parsed.pathname) !== fallbackPathname) return fallbackUrl;

  return fallbackUrl;
}

// ─── Main factory ────────────────────────────────────────────────────────────

export function buildMetadata(
  ctx: SeoContext,
  vars: Record<string, string | number | null | undefined> = {},
): Metadata {
  const tmpl = TEMPLATES[ctx.pageType] ?? TEMPLATES.page;

  const rawTitle = cleanName(ctx.title) || interpolate(tmpl.title, vars);
  const rawDescription = cleanName(ctx.description) || interpolate(tmpl.description, vars);

  const title = rawTitle.trim() || SITE_NAME;
  const description = clampDescription(rawDescription.trim() || SITE_DESCRIPTION);

  const canonical = ctx.canonicalPath
    ? ctx.canonicalPath.startsWith('http')
      ? ctx.canonicalPath
      : absoluteUrl(ctx.canonicalPath)
    : undefined;

  const ogImage = ctx.ogImageUrl
    ? ctx.ogImageUrl.startsWith('http')
      ? ctx.ogImageUrl
      : absoluteUrl(ctx.ogImageUrl)
    : DEFAULT_OG_IMAGE;

  const ogTitle = cleanName(ctx.og?.title) || title;
  const ogDescription = cleanName(ctx.og?.description) || description;
  const rawOgType = ctx.og?.type ?? (ctx.pageType === 'blog' ? 'article' : 'website');
  // Next Metadata OpenGraph types only allow website | article (not product).
  const ogType: 'website' | 'article' = rawOgType === 'article' ? 'article' : 'website';

  const twitterTitle = cleanName(ctx.twitter?.title) || ogTitle;
  const twitterDescription = cleanName(ctx.twitter?.description) || ogDescription;
  const twitterImage = ctx.twitter?.image ?? ogImage;
  const twitterCardRaw = ctx.twitter?.card?.trim();
  const twitterCard: 'summary' | 'summary_large_image' | 'player' | 'app' =
    twitterCardRaw === 'summary' ||
    twitterCardRaw === 'summary_large_image' ||
    twitterCardRaw === 'player' ||
    twitterCardRaw === 'app'
      ? twitterCardRaw
      : 'summary_large_image';

  const noindex =
    ctx.facetView === true ||
    ALWAYS_NOINDEX.has(ctx.pageType) ||
    (ctx.indexable === false && NOINDEX_CAPABLE.has(ctx.pageType));

  const metadata: Metadata = {
    // `absolute` bypasses the root layout's `%s | Khilona Junction` template.
    title: { absolute: normalizeSiteTitle(title) },
    description,
    ...(ctx.keywords && { keywords: ctx.keywords }),
    robots: noindex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    ...(canonical && { alternates: { canonical } }),
    openGraph: {
      siteName: SITE_NAME,
      locale: 'en_IN',
      title: ogTitle,
      description: ogDescription,
      type: ogType,
      url: canonical,
      images: [{ url: ogImage, alt: ogTitle }],
      ...(ogType === 'article' && {
        ...(ctx.og?.publishedAt && { publishedTime: ctx.og.publishedAt }),
        ...(ctx.og?.updatedAt && { modifiedTime: ctx.og.updatedAt }),
        ...(ctx.og?.authorName && { authors: [ctx.og.authorName] }),
        ...(ctx.og?.section && { section: ctx.og.section }),
      }),
    },
    twitter: {
      card: twitterCard,
      title: twitterTitle,
      description: twitterDescription,
      images: [twitterImage],
    },
  };

  return metadata;
}

// ─── Page-specific helpers ───────────────────────────────────────────────────

export function homepageMeta(): Metadata {
  return buildMetadata({ pageType: 'homepage', canonicalPath: '/' });
}

export function productMeta(product: {
  name: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  ogImageUrl?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  /**
   * Accepted (the PIM stores one per product) but deliberately NOT forwarded
   * to buildMetadata — products are not in NOINDEX_CAPABLE, so a stored
   * `noindex` can never silently remove a live product from search.
   */
  robots?: string | null;
  focusKeyword?: string | null;
  keywords?: string | null;
  twitterCard?: string | null;
  imageUrl?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  brand?: { name: string } | null;
  basePrice?: string;
  ageMin?: number | null;
  ageMax?: number | null;
}): Metadata {
  const keywords = product.keywords ?? (product.focusKeyword ? product.focusKeyword : null);
  const age = formatAgeRangeMonths(product.ageMin, product.ageMax);
  const brandName = cleanName(product.brand?.name);
  const price = product.basePrice ? Number(product.basePrice) : NaN;

  return buildMetadata(
    {
      pageType: 'product',
      title: product.metaTitle,
      description: product.metaDescription ?? product.shortDescription,
      canonicalPath: resolveCanonical(product.canonicalUrl, `/products/${product.slug}`),
      ogImageUrl: product.ogImageUrl ?? product.imageUrl,
      keywords,
      og: {
        type: 'product',
        title: product.ogTitle ?? product.metaTitle,
        description: product.ogDescription ?? product.metaDescription ?? product.shortDescription,
      },
      twitter: {
        card: product.twitterCard,
        title: product.ogTitle ?? product.metaTitle,
        description: product.ogDescription ?? product.metaDescription ?? product.shortDescription,
        image: product.ogImageUrl ?? product.imageUrl,
      },
    },
    {
      name: cleanName(product.name),
      brand: brandName,
      price: Number.isFinite(price) ? price.toLocaleString('en-IN') : '',
      brandClause: brandName ? ` from ${brandName}` : '',
      ageClause: age ? `, suitable for ${age}` : '',
      description: product.description ?? product.shortDescription ?? '',
    },
  );
}

export function categoryMeta(category: {
  name: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  exploreCanonicalPath?: string | null;
  /** Total products in this view — used for the description only. */
  productCount?: number | null;
  /** Current pagination page (1-based). Page 2+ of an UNFILTERED listing gets
   *  its own self-referential canonical so deeper pages stay indexable. */
  page?: number;
  /** True when a facet filter (brand/age/price/sort…) is active. Facet views
   *  canonicalise to the base listing (page 1) so search consolidates them. */
  hasFacetFilter?: boolean;
  /**
   * The active subcategory, when one is selected. A subcategory is a
   * destination in its own right and lives at its own path,
   * `/categories/{category}/{subcategory}`.
   */
  subcategory?: { name: string; slug: string; description?: string | null } | null;
}): Metadata {
  const categoryPath = category.exploreCanonicalPath ?? `/categories/${category.slug}`;
  const sub = category.subcategory ?? null;
  const basePath = sub ? `/categories/${category.slug}/${sub.slug}` : categoryPath;
  const page = category.page ?? 1;
  const canonicalPath =
    page > 1 && !category.hasFacetFilter ? `${basePath}?page=${page}` : basePath;
  const titlePage = page > 1 && !category.hasFacetFilter ? page : 1;
  const facetView = category.hasFacetFilter === true;
  const categoryName = cleanName(category.name);

  if (sub) {
    const subName = cleanName(sub.name);
    return buildMetadata(
      {
        pageType: 'subcategory',
        title: titlePage > 1 ? `${subName} – ${categoryName} – Page ${titlePage}` : null,
        description: cleanName(sub.description) || null,
        canonicalPath,
        ogImageUrl: category.imageUrl,
        // 79 subcategories exist for 145 products (Sept 2026): most are empty.
        // An empty subcategory is noindex,follow until products land in it.
        indexable: !isThinListing(category.productCount),
        facetView,
      },
      {
        name: subName,
        toyPhrase: toyPhrase(subName),
        category: categoryName,
        countClause: countClause(category.productCount),
      },
    );
  }

  return buildMetadata(
    {
      pageType: 'category',
      title: category.metaTitle
        ? withPageSuffix(cleanName(category.metaTitle), titlePage)
        : titlePage > 1
          ? `Buy ${toyPhrase(categoryName)} Online in India – Page ${titlePage}`
          : null,
      description: category.metaDescription ?? category.description,
      canonicalPath,
      ogImageUrl: category.imageUrl,
      facetView,
    },
    {
      name: categoryName,
      toyPhrase: toyPhrase(categoryName),
      countClause: countClause(category.productCount),
    },
  );
}

export function brandMeta(brand: {
  name: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  productCount?: number | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'brand',
      title: brand.metaTitle,
      description: brand.metaDescription ?? brand.description,
      canonicalPath: `/brands/${brand.slug}`,
      ogImageUrl: brand.logoUrl,
      indexable: !isThinListing(brand.productCount),
    },
    { name: cleanName(brand.name), countClause: countClause(brand.productCount) },
  );
}

export function collectionMeta(collection: {
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  productCount?: number | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'collection',
      description: collection.description,
      canonicalPath: `/collections/${collection.slug}`,
      ogImageUrl: collection.imageUrl ?? undefined,
      indexable: !isThinListing(collection.productCount),
    },
    { name: cleanName(collection.name), description: collection.description ?? '' },
  );
}

export function blogMeta(post: {
  title: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  excerpt?: string | null;
  coverImageUrl?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'blog',
      title: post.metaTitle ?? post.title,
      description: post.metaDescription ?? post.excerpt,
      canonicalPath: `/blog/${post.slug}`,
      ogImageUrl: post.coverImageUrl,
      og: {
        type: 'article',
        publishedAt: post.publishedAt ?? undefined,
        updatedAt: post.updatedAt ?? undefined,
        authorName: post.authorName ?? undefined,
        section: 'Toys & Play',
      },
    },
    { title: post.title, excerpt: post.excerpt ?? '' },
  );
}

export function pageMeta(page: {
  title: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  description?: string | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'page',
      title: page.metaTitle ?? page.title,
      description: page.metaDescription ?? page.description,
      canonicalPath: `/${page.slug}`,
    },
    { title: page.title, description: page.description ?? '' },
  );
}

export function policyMeta(policy: { title: string; slug: string; type: string }): Metadata {
  return buildMetadata(
    {
      pageType: 'policy',
      canonicalPath: `/${policy.slug}`,
    },
    { title: policy.title },
  );
}

/** Search results are never indexable — the query space is unbounded. */
export function searchMeta(query?: string): Metadata {
  return buildMetadata({ pageType: 'search' }, { query: query ?? '' });
}

/** Wishlist, compare, personalised collections and other per-visitor pages. */
export function utilityMeta(title: string, description?: string): Metadata {
  return buildMetadata({ pageType: 'utility', title, description });
}

// ─── Explore / discovery dimensions ───────────────────────────────────────────

export type ExploreDimensionType = 'age' | 'interest' | 'occasion' | 'budget' | 'trending';

/**
 * The admin seeds every dimension with `"{name} | Khilona Junction"` as its
 * SEO title. That string is a placeholder, not an editorial choice, so it is
 * treated as unset and the intent-matched template below applies instead.
 * Any other stored value is an explicit override and wins.
 */
export function isPlaceholderSeoTitle(seoTitle: string | null | undefined, name: string): boolean {
  const t = cleanName(seoTitle).toLowerCase();
  if (!t) return true;
  const n = cleanName(name).toLowerCase();
  return t === n || t === `${n} | ${SITE_NAME.toLowerCase()}` || t === `explore ${n} toys | ${SITE_NAME.toLowerCase()}`;
}

function isPlaceholderSeoDescription(desc: string | null | undefined, name: string): boolean {
  const d = cleanName(desc).toLowerCase();
  if (!d) return true;
  const n = cleanName(name).toLowerCase();
  return (
    d === `shop ${n} — premium toys with fast delivery across india.` ||
    d === `discover the best ${n} at khilona junction` ||
    d.startsWith(`discover ${n} toys — curated for`)
  );
}

export function exploreTitle(type: string, rawName: string): string {
  const name = cleanName(rawName);
  switch (type) {
    case 'age':
      return `Toys for ${name} – Buy Online in India`;
    case 'budget':
      // Sized so " | Khilona Junction" still fits in 60 characters.
      return /^under/i.test(name) ? `Toys ${name} for Kids – Gift Ideas` : `Kids Toys ${name} – Shop by Budget`;
    case 'occasion':
      return `${name} for Kids – Gift Ideas Online`;
    case 'trending':
      return `${name} – Trending Toys for Kids in India`;
    case 'interest':
    default:
      return `${toyPhrase(name)} for Kids – Buy Online in India`;
  }
}

export function exploreDescription(type: string, rawName: string, productCount?: number | null): string {
  const name = cleanName(rawName);
  const count = countClause(productCount);
  switch (type) {
    case 'age':
      return `Age-appropriate toys for ${name}${count}. Safe, developmentally matched picks with fast delivery across India from ${SITE_NAME}.`;
    case 'budget':
      return `Great kids' toys ${/^under/i.test(name) ? name.toLowerCase() : `priced ${name}`}${count}. Quality-checked picks at every budget with fast delivery across India.`;
    case 'occasion':
      return `${name} for kids${count}: thoughtful toy and gift ideas by age and interest, with gift wrapping and fast delivery across India.`;
    case 'trending':
      return `${name}: the toys Indian parents are buying right now${count}. Fast delivery across India from ${SITE_NAME}.`;
    case 'interest':
    default:
      return `Shop ${toyPhrase(name).toLowerCase()} for kids${count}. Curated for skills and fun, with fast delivery across India from ${SITE_NAME}.`;
  }
}

export function exploreMeta(dimension: {
  name: string;
  slug: string;
  type: string;
  title?: string | null;
  description?: string | null;
  canonicalPath?: string | null;
  imageUrl?: string | null;
  productCount?: number | null;
}): Metadata {
  const title = isPlaceholderSeoTitle(dimension.title, dimension.name) ? null : dimension.title;
  const description = isPlaceholderSeoDescription(dimension.description, dimension.name)
    ? null
    : dimension.description;
  return buildMetadata(
    {
      pageType: 'explore',
      title,
      description,
      canonicalPath: dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`,
      ogImageUrl: dimension.imageUrl,
      indexable: !isThinListing(dimension.productCount),
    },
    {
      name: cleanName(dimension.name),
      exploreTitle: exploreTitle(dimension.type, dimension.name),
      exploreDescription: exploreDescription(dimension.type, dimension.name, dimension.productCount),
    },
  );
}

export function giftFinderMeta(): Metadata {
  return buildMetadata({ pageType: 'gift-finder', canonicalPath: '/explore/gift-finder' });
}

/**
 * Used exclusively for "not found" / fetch-failure fallbacks (every call site
 * across the app is a `return fallbackMeta('X Not Found')` catch branch).
 * Emits noindex: a fallback title is never a page worth indexing.
 */
export function fallbackMeta(title: string, description?: string): Metadata {
  return buildMetadata({ pageType: 'utility', title, description: description ?? undefined });
}
