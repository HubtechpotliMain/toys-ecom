/**
 * Sitemap architecture.
 *
 * One index (`/sitemap.xml`) pointing at per-entity child sitemaps
 * (`/sitemaps/<segment>.xml`). Splitting by entity keeps each file small and
 * fast to build, lets Search Console report coverage per page type, and
 * scales past the 50,000-URL / 50 MB ceiling of a single file — products are
 * chunked into files of PRODUCTS_PER_SITEMAP.
 *
 * Inclusion rules (the sitemap is a statement of what we WANT indexed):
 *   - canonical URLs only — lowercase paths, no query strings, no redirects;
 *   - nothing that is `noindex`: search, utility pages, and listing pages
 *     that fall under MIN_INDEXABLE_PRODUCTS (brand / explore / collection /
 *     subcategory pages that are still empty);
 *   - categories that canonicalise to an explore page are listed as that
 *     explore page, not twice.
 */
import { catalogApi, cmsApi, discoveryApi } from '@/lib/api';
import { getSiteUrl } from '@/lib/format';
import { isThinListing } from '@/lib/seo-engine';

export const PRODUCTS_PER_SITEMAP = 1000;
/**
 * The API's hard page-size ceiling (`@Max(100)` in apps/api pagination.dto).
 * Asking for more is a 400, not a clamp — a page size of 200 here once left
 * the product sitemap and the Merchant feed empty in production for weeks.
 */
export const API_MAX_PAGE_SIZE = 100;
const PRODUCT_PAGE_SIZE = API_MAX_PAGE_SIZE;

/**
 * During `next build` the API may be unreachable; tolerate that so a deploy
 * still ships. At runtime a failed fetch must throw instead: ISR then keeps
 * serving the last good file rather than caching an empty-but-valid one.
 */
export function shouldThrowOnFetchError(): boolean {
  return process.env.NEXT_PHASE !== 'phase-production-build';
}

export type ChangeFreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

export interface SitemapImage {
  loc: string;
  title?: string;
}

export interface SitemapUrl {
  loc: string;
  lastmod?: string;
  changefreq?: ChangeFreq;
  priority?: number;
  images?: SitemapImage[];
}

export const STATIC_SEGMENTS = ['pages', 'categories', 'brands', 'collections', 'explore', 'blog'] as const;
export type StaticSegment = (typeof STATIC_SEGMENTS)[number];

// ─── URL helpers ──────────────────────────────────────────────────────────────

const SITE = getSiteUrl();

/** Canonical form of a catalogue path: lowercase, single slashes, no trailing slash. */
export function canonicalPath(path: string): string {
  const cleaned = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  return cleaned.toLowerCase();
}

export function absolute(path: string): string {
  return `${SITE}${canonicalPath(path)}`;
}

function resolveImage(raw: string | null | undefined, title?: string): SitemapImage[] | undefined {
  if (!raw) return undefined;
  const loc = raw.startsWith('http') ? raw : `${SITE}${raw}`;
  return [{ loc, ...(title ? { title } : {}) }];
}

function isoDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function entry(
  path: string,
  opts: { freq?: ChangeFreq; priority?: number; lastmod?: string | null; images?: SitemapImage[] } = {},
): SitemapUrl {
  const lastmod = isoDate(opts.lastmod);
  return {
    loc: absolute(path),
    ...(opts.freq && { changefreq: opts.freq }),
    ...(opts.priority != null && { priority: opts.priority }),
    ...(lastmod && { lastmod }),
    ...(opts.images?.length ? { images: opts.images } : {}),
  };
}

/** Runs `fn` over `items` with bounded concurrency; failures resolve to null. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      try {
        out[i] = await fn(items[i]!);
      } catch {
        out[i] = null;
      }
    }
  });
  await Promise.all(workers);
  return out;
}

// ─── Segments ─────────────────────────────────────────────────────────────────

/**
 * Hand-maintained list of evergreen routes. `/search`, `/cart`, `/wishlist`,
 * `/compare`, auth and account flows are deliberately absent — they are
 * noindex. Policy and CMS pages are appended from the API.
 */
const STATIC_ROUTES: SitemapUrl[] = [
  entry('/', { freq: 'daily', priority: 1.0 }),
  entry('/products', { freq: 'daily', priority: 0.9 }),
  entry('/categories', { freq: 'weekly', priority: 0.8 }),
  entry('/explore', { freq: 'weekly', priority: 0.7 }),
  entry('/brands', { freq: 'weekly', priority: 0.6 }),
  entry('/collections', { freq: 'weekly', priority: 0.6 }),
  entry('/explore/gift-finder', { freq: 'monthly', priority: 0.5 }),
  entry('/blog', { freq: 'weekly', priority: 0.6 }),
  entry('/about', { freq: 'yearly', priority: 0.4 }),
  entry('/faq', { freq: 'monthly', priority: 0.4 }),
  entry('/contact', { freq: 'yearly', priority: 0.3 }),
];

/** Unedited CMS pages keep the editor's default slug and are not real destinations. */
const PLACEHOLDER_PAGE_SLUG = /^new-page-\d+$/;
/** CMS pages mounted on a first-class route; /pages/<slug> 301s there. */
const ROUTED_PAGE_SLUGS = new Set(['about']);

/** The canonical policy text lives at /policies/<slug>; a policy-type CMS page is a duplicate. */
export function isCmsPolicyStub(page: { pageType?: string | null }): boolean {
  return page.pageType === 'policy';
}

async function pagesSegment(): Promise<SitemapUrl[]> {
  const [policies, pages] = await Promise.all([
    cmsApi.getPolicies().then((r) => r.data ?? []).catch(() => []),
    cmsApi.getPages().then((r) => r.data ?? []).catch(() => []),
  ]);
  return [
    ...STATIC_ROUTES,
    ...policies.map((p) => entry(`/policies/${p.slug}`, { freq: 'yearly', priority: 0.2, lastmod: p.updatedAt })),
    ...pages
      // Skip placeholders and pages mounted on a first-class route (/about…),
      // which 301 there from /pages/… and would list a redirect.
      .filter((p) => p.slug && !PLACEHOLDER_PAGE_SLUG.test(p.slug) && !ROUTED_PAGE_SLUGS.has(p.slug.toLowerCase()))
      // Policy-type CMS pages are stub copies of the /policies/* documents
      // (confirmed live: /pages/privacy duplicated /policies/privacy-policy).
      .filter((p) => !isCmsPolicyStub(p))
      .map((p) => entry(`/pages/${p.slug}`, { freq: 'monthly', priority: 0.4, lastmod: p.updatedAt })),
  ];
}

async function categoriesSegment(): Promise<SitemapUrl[]> {
  const categories = (await catalogApi.getCategories()).data ?? [];
  const details = await mapLimit(categories, 6, (c) => catalogApi.getCategory(c.slug, { limit: 1 }));
  const out: SitemapUrl[] = [];
  const subJobs: Array<{ categorySlug: string; subSlug: string; imageUrl: string | null }> = [];

  categories.forEach((c, i) => {
    const detail = details[i]?.data;
    // A category whose canonical points at an explore page is listed there.
    if (detail?.exploreCanonicalPath) return;
    out.push(
      entry(`/categories/${c.slug}`, {
        freq: 'weekly',
        priority: 0.8,
        lastmod: c.updatedAt,
        images: resolveImage(c.imageUrl, c.name),
      }),
    );
    for (const sub of detail?.subcategories ?? []) {
      subJobs.push({ categorySlug: c.slug, subSlug: sub.slug, imageUrl: sub.imageUrl });
    }
  });

  // Subcategories are listed only once they hold enough products to be a
  // useful landing page — the same gate the page itself uses for `noindex`.
  const subCounts = await mapLimit(subJobs, 8, (job) =>
    catalogApi
      .getCategory(job.categorySlug, { subcategory: job.subSlug, limit: 1 })
      .then((r) => r.data?.meta?.total ?? 0),
  );
  subJobs.forEach((job, i) => {
    if (isThinListing(subCounts[i] ?? 0)) return;
    out.push(
      entry(`/categories/${job.categorySlug}/${job.subSlug}`, {
        freq: 'weekly',
        priority: 0.7,
        images: resolveImage(job.imageUrl),
      }),
    );
  });
  return out;
}

async function brandsSegment(): Promise<SitemapUrl[]> {
  const brands = (await catalogApi.getBrands()).data ?? [];
  const details = await mapLimit(brands, 6, (b) => catalogApi.getBrand(b.slug));
  return brands.flatMap((b, i) => {
    const count = details[i]?.data?.products?.length ?? 0;
    if (isThinListing(count)) return [];
    return [
      entry(`/brands/${b.slug}`, {
        freq: 'weekly',
        priority: 0.6,
        lastmod: b.updatedAt,
        images: resolveImage(b.logoUrl, b.name),
      }),
    ];
  });
}

async function collectionsSegment(): Promise<SitemapUrl[]> {
  const collections = (await catalogApi.getCollections()).data ?? [];
  const details = await mapLimit(collections, 6, (c) => catalogApi.getCollection(c.slug, { limit: 12 }));
  return collections.flatMap((c, i) => {
    const count = details[i]?.data?.products?.length ?? 0;
    if (isThinListing(count)) return [];
    return [
      entry(`/collections/${c.slug}`, {
        freq: 'weekly',
        priority: 0.7,
        lastmod: c.updatedAt,
        images: resolveImage(c.imageUrl, c.name),
      }),
    ];
  });
}

async function exploreSegment(): Promise<SitemapUrl[]> {
  const nav = (await discoveryApi.getNav()).data;
  if (!nav) return [];
  const dims = (['age', 'interest', 'occasion', 'budget', 'trending'] as const).flatMap((type) =>
    (nav[type] ?? []).map((item) => ({ type, slug: item.slug, imageUrl: item.imageUrl })),
  );
  const landings = await mapLimit(dims, 6, (d) => discoveryApi.getLanding(d.type, d.slug, 1, { limit: 1 } as never));
  return dims.flatMap((d, i) => {
    const landing = landings[i]?.data;
    if (!landing || isThinListing(landing.meta?.total)) return [];
    const path = landing.dimension.canonicalPath ?? `/explore/${d.type}/${d.slug}`;
    return [
      entry(path, {
        freq: 'weekly',
        priority: d.type === 'age' || d.type === 'budget' ? 0.8 : 0.7,
        images: resolveImage(landing.dimension.heroImageUrl ?? d.imageUrl, landing.dimension.name),
      }),
    ];
  });
}

async function blogSegment(): Promise<SitemapUrl[]> {
  const posts = (await catalogApiSafe(() => cmsApi.getBlogs())) ?? [];
  return posts.map((b) =>
    entry(`/blog/${b.slug}`, {
      freq: 'monthly',
      priority: 0.6,
      lastmod: b.publishedAt,
      images: resolveImage(b.coverImageUrl, b.title),
    }),
  );
}

async function catalogApiSafe<T>(fn: () => Promise<{ data?: T | null }>): Promise<T | null> {
  try {
    return (await fn()).data ?? null;
  } catch {
    return null;
  }
}

// ─── Products ─────────────────────────────────────────────────────────────────

export async function countProducts(): Promise<number> {
  try {
    const res = await catalogApi.getProducts({ page: 1, limit: 1 } as never);
    return res.meta?.total ?? res.data?.length ?? 0;
  } catch {
    return 0;
  }
}

export function productChunkCount(total: number): number {
  return Math.max(1, Math.ceil(total / PRODUCTS_PER_SITEMAP));
}

/** Zero-based chunk of PRODUCTS_PER_SITEMAP products. */
export async function productsSegment(chunk: number): Promise<SitemapUrl[]> {
  const out: SitemapUrl[] = [];
  const firstPage = chunk * (PRODUCTS_PER_SITEMAP / PRODUCT_PAGE_SIZE) + 1;
  const lastPage = firstPage + PRODUCTS_PER_SITEMAP / PRODUCT_PAGE_SIZE - 1;
  for (let page = firstPage; page <= lastPage; page += 1) {
    let items;
    try {
      items = (await catalogApi.getProducts({ page, limit: PRODUCT_PAGE_SIZE } as never)).data ?? [];
    } catch (err) {
      if (shouldThrowOnFetchError()) throw err;
      break;
    }
    for (const p of items) {
      if (!p.slug) continue;
      out.push(
        entry(`/products/${p.slug}`, {
          freq: 'weekly',
          priority: 0.8,
          lastmod: p.updatedAt,
          images: resolveImage(p.thumbnailUrl, p.name),
        }),
      );
    }
    if (items.length < PRODUCT_PAGE_SIZE) break;
  }
  return out;
}

// ─── Dispatch ─────────────────────────────────────────────────────────────────

export async function buildSegment(name: string): Promise<SitemapUrl[] | null> {
  switch (name) {
    case 'pages':
      return pagesSegment();
    case 'categories':
      return categoriesSegment();
    case 'brands':
      return brandsSegment();
    case 'collections':
      return collectionsSegment();
    case 'explore':
      return exploreSegment();
    case 'blog':
      return blogSegment();
    default: {
      const m = /^products-(\d+)$/.exec(name);
      if (!m) return null;
      return productsSegment(Number(m[1]));
    }
  }
}

export async function listSegments(): Promise<string[]> {
  const total = await countProducts();
  const chunks = productChunkCount(total);
  return [...STATIC_SEGMENTS, ...Array.from({ length: chunks }, (_, i) => `products-${i}`)];
}

// ─── XML ──────────────────────────────────────────────────────────────────────

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** De-duplicates by `loc`, keeping the first occurrence. */
export function dedupe(urls: SitemapUrl[]): SitemapUrl[] {
  const seen = new Set<string>();
  return urls.filter((u) => {
    if (seen.has(u.loc)) return false;
    seen.add(u.loc);
    return true;
  });
}

export function renderUrlset(urls: SitemapUrl[]): string {
  const rows = dedupe(urls).map((u) => {
    const images = (u.images ?? [])
      .map(
        (img) =>
          `    <image:image><image:loc>${escapeXml(img.loc)}</image:loc>${img.title ? `<image:title>${escapeXml(img.title)}</image:title>` : ''}</image:image>`,
      )
      .join('\n');
    return [
      '  <url>',
      `    <loc>${escapeXml(u.loc)}</loc>`,
      u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>` : '',
      u.changefreq ? `    <changefreq>${u.changefreq}</changefreq>` : '',
      u.priority != null ? `    <priority>${u.priority.toFixed(1)}</priority>` : '',
      images,
      '  </url>',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>`;
}

/**
 * `lastmod` is written only when the caller knows when the child files last
 * changed. It used to default to the render time, which told crawlers every
 * child sitemap had changed on every request; an absent value is valid and
 * honest.
 */
export function renderIndex(segments: string[], lastmod?: string): string {
  const rows = segments.map((s) => {
    const loc = `    <loc>${escapeXml(`${SITE}/sitemaps/${s}.xml`)}</loc>`;
    const mod = lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : '';
    return `  <sitemap>\n${loc}${mod}\n  </sitemap>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</sitemapindex>`;
}
