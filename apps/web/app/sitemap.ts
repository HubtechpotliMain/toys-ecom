import type { MetadataRoute } from 'next';
import { catalogApi, cmsApi, discoveryApi } from '@/lib/api';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

type Frequency = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

function url(
  path: string,
  opts: { freq?: Frequency; priority?: number; lastmod?: string; images?: string[] } = {},
): MetadataRoute.Sitemap[number] {
  return {
    url: `${SITE}${path}`,
    ...(opts.freq && { changeFrequency: opts.freq }),
    ...(opts.priority != null && { priority: opts.priority }),
    ...(opts.lastmod && { lastModified: opts.lastmod }),
    ...(opts.images?.length ? { images: opts.images } : {}),
  };
}

// ─── Static routes with SEO priority weights ─────────────────────────────────

const STATIC_ROUTES: MetadataRoute.Sitemap = [
  url('/', { freq: 'daily', priority: 1.0 }),
  url('/explore', { freq: 'daily', priority: 0.9 }),
  url('/products', { freq: 'daily', priority: 0.85 }),
  url('/categories', { freq: 'weekly', priority: 0.75 }),
  url('/brands', { freq: 'weekly', priority: 0.75 }),
  url('/search', { freq: 'weekly', priority: 0.6 }),
  url('/explore/gift-finder', { freq: 'weekly', priority: 0.8 }),
  url('/blog', { freq: 'weekly', priority: 0.65 }),
  url('/about', { freq: 'yearly', priority: 0.4 }),
  url('/faq', { freq: 'monthly', priority: 0.4 }),
  url('/contact', { freq: 'yearly', priority: 0.3 }),
  url('/terms', { freq: 'yearly', priority: 0.2 }),
  url('/privacy', { freq: 'yearly', priority: 0.2 }),
  url('/shipping-policy', { freq: 'yearly', priority: 0.2 }),
  url('/refund', { freq: 'yearly', priority: 0.2 }),
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const [navRes, brandsRes, collectionsRes, categoriesRes, blogsRes] = await Promise.all([
      discoveryApi.getNav().catch(() => ({ data: null })),
      catalogApi.getBrands().catch(() => ({ data: [] })),
      catalogApi.getCollections().catch(() => ({ data: [] })),
      catalogApi.getCategories().catch(() => ({ data: [] })),
      cmsApi.getBlogs().catch(() => ({ data: [] })),
    ]);

    // Discovery dimensions
    const discoveryRoutes: MetadataRoute.Sitemap = [];
    const nav = navRes.data;
    if (nav) {
      for (const type of ['age', 'interest', 'occasion', 'budget', 'trending'] as const) {
        for (const item of nav[type] ?? []) {
          discoveryRoutes.push(url(`/explore/${type}/${item.slug}`, { freq: 'weekly', priority: 0.8 }));
        }
      }
    }

    // Category routes
    const categoryRoutes: MetadataRoute.Sitemap = (categoriesRes.data ?? []).map((c) =>
      url(`/categories/${c.slug}`, { freq: 'weekly', priority: 0.75 }),
    );

    // Brand routes
    const brandRoutes: MetadataRoute.Sitemap = (brandsRes.data ?? []).map((b) =>
      url(`/brands/${b.slug}`, { freq: 'weekly', priority: 0.7 }),
    );

    // Collection routes
    const collectionRoutes: MetadataRoute.Sitemap = (collectionsRes.data ?? []).map((c) =>
      url(`/collections/${c.slug}`, { freq: 'weekly', priority: 0.7 }),
    );

    // Blog routes
    const blogRoutes: MetadataRoute.Sitemap = (blogsRes.data ?? []).map((b) =>
      url(`/blog/${b.slug}`, {
        freq: 'weekly',
        priority: 0.65,
        lastmod: b.publishedAt ?? undefined,
      }),
    );

    // Product routes — paginated up to 5,000 products
    const productRoutes: MetadataRoute.Sitemap = [];
    try {
      let page = 1;
      const limit = 200;
      const maxPages = 25;
      while (page <= maxPages) {
        const res = await catalogApi.getProducts({ page, limit } as never);
        const items = res.data ?? [];
        for (const p of items) {
          productRoutes.push(
            url(`/products/${p.slug}`, {
              freq: 'weekly',
              priority: 0.8,
              ...(p.thumbnailUrl ? { images: [p.thumbnailUrl.startsWith('http') ? p.thumbnailUrl : `${SITE}${p.thumbnailUrl}`] } : {}),
            }),
          );
        }
        if (items.length < limit) break;
        page += 1;
      }
    } catch {
      // Products optional if API unavailable
    }

    return [
      ...STATIC_ROUTES,
      ...discoveryRoutes,
      ...categoryRoutes,
      ...brandRoutes,
      ...collectionRoutes,
      ...blogRoutes,
      ...productRoutes,
    ];
  } catch {
    return STATIC_ROUTES;
  }
}
