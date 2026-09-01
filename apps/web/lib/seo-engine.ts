/**
 * Enterprise SEO Engine — Web Layer
 *
 * Central metadata factory for every public page type.
 * All generateMetadata() functions MUST use this — never construct metadata manually.
 *
 * Priority: database override → entity fields → SEO template → smart fallback
 */
import type { Metadata } from 'next';
import { absoluteUrl, getSiteUrl } from './format';

const SITE_URL = getSiteUrl();
const SITE_NAME = 'Khilona Junction';
const SITE_DESCRIPTION = "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.";
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;

// ─── Type Definitions ────────────────────────────────────────────────────────

export type SeoPageType =
  | 'homepage' | 'product' | 'category' | 'subcategory' | 'brand'
  | 'collection' | 'blog' | 'page' | 'policy' | 'search'
  | 'explore' | 'gift-finder' | 'campaign' | 'landing';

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
   * There is deliberately NO robots/noindex knob here.
   *
   * Every page this site serves is meant to be indexable, and a single
   * misplaced `noindex` is invisible in the UI while silently removing a page
   * from search entirely. Keeping the directive out of the context type means
   * no call site can reintroduce one by accident. buildMetadata() emits a
   * fixed `index,follow` below.
   */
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

// ─── Template definitions (mirrors database meta_templates) ──────────────────

const TEMPLATES: Record<SeoPageType, { title: string; description: string }> = {
  homepage: {
    title: `${SITE_NAME} | Premium Toys for Every Age`,
    description: SITE_DESCRIPTION,
  },
  product: {
    title: `{{name}} | ${SITE_NAME}`,
    description: `Buy {{name}} by {{brand}} at ₹{{price}}. Safe, quality toys for ages {{ageMin}}-{{ageMax}} delivered across India.`,
  },
  category: {
    title: `{{name}} Toys | Shop at ${SITE_NAME}`,
    description: `Explore our {{name}} toy collection. Safe, premium toys curated for Indian families. Free delivery above ₹499.`,
  },
  subcategory: {
    title: `{{name}} | {{category}} | ${SITE_NAME}`,
    description: `Shop {{name}} in {{category}} at ${SITE_NAME}. Quality toys for children of all ages.`,
  },
  brand: {
    title: `{{name}} Toys | ${SITE_NAME}`,
    description: `Shop all {{name}} products at ${SITE_NAME}. Premium {{name}} toys with guaranteed quality and fast delivery.`,
  },
  collection: {
    title: `{{name}} Collection | ${SITE_NAME}`,
    description: `Discover our curated {{name}} collection — expertly selected toys for joyful play.`,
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
    description: `Read our {{title}} at ${SITE_NAME}.`,
  },
  search: {
    title: `Search: "{{query}}" | ${SITE_NAME}`,
    description: `Search results for "{{query}}" at ${SITE_NAME}.`,
  },
  explore: {
    title: `Explore {{name}} Toys | ${SITE_NAME}`,
    description: `Discover {{name}} toys — curated for {{audience}} with fast delivery across India.`,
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
};

// ─── Template interpolation ───────────────────────────────────────────────────

function interpolate(template: string, vars: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v != null ? String(v) : '';
  });
}

// ─── Title normalization ──────────────────────────────────────────────────────

/**
 * Ensures the document <title> carries the site name exactly once. Every
 * TEMPLATES entry and every DB metaTitle override is meant to already read as
 * a complete title, but they're inconsistent about whether they include the
 * site name themselves (some do — "X | Khilona Junction" — some don't, e.g.
 * a bare product metaTitle). Returning a plain string here would let the root
 * layout's `%s | Khilona Junction` title.template append a second copy
 * (confirmed live: "X | Khilona Junction | Khilona Junction"). Centralizing
 * this check — rather than a strict "ends with '| Khilona Junction'" regex —
 * because template phrasing varies (e.g. the category default ends in
 * "...Shop at Khilona Junction", not a clean pipe-suffix). Callers must pair
 * this with `title: { absolute: ... }` in the returned Metadata so Next.js
 * never re-applies the parent template on top.
 */
function normalizeSiteTitle(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  if (!trimmed) return SITE_NAME;
  return trimmed.toLowerCase().includes(SITE_NAME.toLowerCase()) ? trimmed : `${trimmed} | ${SITE_NAME}`;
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
 * stored overrides included `https://www.example.in/products/...` and
 * `https://www.khilonajunction.com/cartoon-...` (missing the `/products/`
 * segment) — both would previously have been trusted as-is.
 *
 * `fallbackPath` is the entity's own correct canonical path (as already
 * computed by each *Meta() helper, including any legitimate non-default
 * target like a category's exploreCanonicalPath) — the override is only
 * accepted when it resolves to that exact path on the production host.
 * Never falls back to the homepage; never invents a redirect.
 */
function resolveCanonical(overrideUrl: string | null | undefined, fallbackPath: string): string {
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

  const rawTitle = ctx.title ?? interpolate(tmpl.title, vars);
  const rawDescription = ctx.description ?? interpolate(tmpl.description, vars);

  const title = rawTitle.trim() || SITE_NAME;
  const description = (rawDescription.trim() || SITE_DESCRIPTION).slice(0, 160);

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

  const ogTitle = ctx.og?.title ?? title;
  const ogDescription = ctx.og?.description ?? description;
  const rawOgType = ctx.og?.type ?? (ctx.pageType === 'blog' ? 'article' : 'website');
  // Next Metadata OpenGraph types only allow website | article (not product).
  const ogType: 'website' | 'article' = rawOgType === 'article' ? 'article' : 'website';

  const twitterTitle = ctx.twitter?.title ?? ogTitle;
  const twitterDescription = ctx.twitter?.description ?? ogDescription;
  const twitterImage = ctx.twitter?.image ?? ogImage;
  const twitterCardRaw = ctx.twitter?.card?.trim();
  const twitterCard: 'summary' | 'summary_large_image' | 'player' | 'app' =
    twitterCardRaw === 'summary' ||
    twitterCardRaw === 'summary_large_image' ||
    twitterCardRaw === 'player' ||
    twitterCardRaw === 'app'
      ? twitterCardRaw
      : 'summary_large_image';

  // Fixed, not derived. See the note on SeoContext above.
  const robotsDirective = 'index,follow';

  const metadata: Metadata = {
    // `absolute` bypasses the root layout's `%s | Khilona Junction` title
    // template entirely — normalizeSiteTitle() already guarantees the site
    // name appears exactly once, so letting the template run again would
    // reintroduce the duplication bug this was built to fix. OG/Twitter
    // titles below intentionally keep using the un-normalized `title` — that
    // behavior is unchanged from before and wasn't part of the reported bug.
    title: { absolute: normalizeSiteTitle(title) },
    description,
    ...(ctx.keywords && { keywords: ctx.keywords }),
    robots: robotsDirective,
    ...(canonical && { alternates: { canonical } }),
    openGraph: {
      siteName: SITE_NAME,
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
  return buildMetadata({ pageType: 'homepage' });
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
   * to buildMetadata — a stored `noindex` on a live product silently removes
   * it from search with nothing in the storefront to show for it. Every page
   * emits `index,follow`.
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
  const keywords =
    product.keywords ??
    (product.focusKeyword ? product.focusKeyword : null);

  return buildMetadata(
    {
      pageType: 'product',
      title: product.metaTitle,
      description: product.metaDescription ?? product.shortDescription,
      // Validated against production host/placeholder domains/correct path —
      // a bad stored canonicalUrl (confirmed live: example.com, example.in,
      // and a path missing /products/) falls back to the generated canonical
      // rather than being trusted as-is.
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
      name: product.name,
      brand: product.brand?.name ?? '',
      price: product.basePrice ?? '',
      ageMin: product.ageMin ?? '',
      ageMax: product.ageMax ?? '',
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
  /** Current pagination page (1-based). Page 2+ gets its own self-referential canonical
   *  instead of collapsing into page 1, so deeper category pages remain indexable. */
  page?: number;
  /** True when a facet filter (brand/age/price) is active. Facet views keep
   *  the base category's canonical, which is what de-duplicates them for
   *  search — they are no longer noindexed. A subcategory is NOT a facet: see
   *  the `subcategory` field below. */
  hasFacetFilter?: boolean;
  /**
   * The active subcategory, when one is selected.
   *
   * A subcategory is a destination in its own right — "Diecast Toys → Rally
   * Cars" is what a shopper actually searches for — not a filter on the parent
   * page. It used to be lumped in with brand/age/price, which meant its view
   * both carried the parent's canonical AND was noindexed: two independent
   * reasons it could never appear in search. Now it gets its own
   * self-referential canonical and its own title/description off the
   * `subcategory` template.
   */
  subcategory?: { name: string; slug: string } | null;
}): Metadata {
  const categoryPath = category.exploreCanonicalPath ?? `/categories/${category.slug}`;
  const sub = category.subcategory ?? null;

  // The canonical target for THIS view. A subcategory points at itself, so
  // search treats it as its own page; brand/age/price facets on top of it
  // still fold back here rather than to the bare parent category.
  const basePath = sub
    ? `${categoryPath}?subcategory=${encodeURIComponent(sub.slug)}`
    : categoryPath;
  const page = category.page ?? 1;
  const canonicalPath =
    page > 1 ? `${basePath}${sub ? '&' : '?'}page=${page}` : basePath;

  if (sub) {
    return buildMetadata(
      {
        pageType: 'subcategory',
        canonicalPath,
        ogImageUrl: category.imageUrl,
      },
      { name: sub.name, category: category.name },
    );
  }

  return buildMetadata(
    {
      pageType: 'category',
      title: category.metaTitle,
      description: category.metaDescription ?? category.description,
      canonicalPath,
      ogImageUrl: category.imageUrl,
    },
    { name: category.name },
  );
}

export function brandMeta(brand: {
  name: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  description?: string | null;
  logoUrl?: string | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'brand',
      title: brand.metaTitle,
      description: brand.metaDescription ?? brand.description,
      canonicalPath: `/brands/${brand.slug}`,
      ogImageUrl: brand.logoUrl,
    },
    { name: brand.name },
  );
}

export function collectionMeta(collection: {
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'collection',
      canonicalPath: `/collections/${collection.slug}`,
      ogImageUrl: collection.imageUrl ?? undefined,
    },
    { name: collection.name, description: collection.description ?? '' },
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

export function policyMeta(policy: {
  title: string;
  slug: string;
  type: string;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'policy',
      canonicalPath: `/${policy.slug}`,
    },
    { title: policy.title },
  );
}

export function searchMeta(query?: string): Metadata {
  return buildMetadata({ pageType: 'search' }, { query: query ?? '' });
}

export function exploreMeta(dimension: {
  name: string;
  slug: string;
  type: string;
  title?: string | null;
  description?: string | null;
  canonicalPath?: string | null;
}): Metadata {
  return buildMetadata(
    {
      pageType: 'explore',
      title: dimension.title,
      description: dimension.description,
      canonicalPath: dimension.canonicalPath ?? `/explore/${dimension.type}/${dimension.slug}`,
    },
    { name: dimension.name, audience: dimension.name },
  );
}

export function giftFinderMeta(): Metadata {
  return buildMetadata({ pageType: 'gift-finder' });
}

/** Fallback for pages with no specific data */
/**
 * Used exclusively for "not found" / fetch-failure fallbacks (every call site
 * across the app is a `return fallbackMeta('X Not Found')` catch branch).
 */
export function fallbackMeta(title: string, description?: string): Metadata {
  return buildMetadata({ pageType: 'page', title, description: description ?? undefined });
}
