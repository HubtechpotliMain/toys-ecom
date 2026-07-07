import type { MetadataRoute } from 'next';
import { catalogApi, cmsApi, discoveryApi } from '@/lib/api';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE}/explore`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/products`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE}/categories`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE}/brands`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE}/collections`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE}/blog`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE}/search`, changeFrequency: 'weekly', priority: 0.5 },
    { url: `${SITE}/about`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/faq`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/contact`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/shipping-policy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/refund`, changeFrequency: 'yearly', priority: 0.2 },
  ];

  try {
    const [navRes, brandsRes, collectionsRes, categoriesRes, blogsRes] = await Promise.all([
      discoveryApi.getNav(),
      catalogApi.getBrands(),
      catalogApi.getCollections(),
      catalogApi.getCategories(),
      cmsApi.getBlogs(),
    ]);

    const nav = navRes.data;
    const discoveryRoutes: MetadataRoute.Sitemap = [];
    if (nav) {
      for (const type of ['age', 'interest', 'occasion', 'budget', 'trending'] as const) {
        for (const item of nav[type] ?? []) {
          discoveryRoutes.push({
            url: `${SITE}/explore/${type}/${item.slug}`,
            changeFrequency: 'weekly',
            priority: 0.8,
          });
        }
      }
    }

    const brandRoutes = (brandsRes.data ?? []).map((b) => ({
      url: `${SITE}/brands/${b.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));

    const collectionRoutes = (collectionsRes.data ?? []).map((c) => ({
      url: `${SITE}/collections/${c.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));

    const categoryRoutes = (categoriesRes.data ?? []).map((c) => ({
      url: `${SITE}/categories/${c.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));

    const blogRoutes = (blogsRes.data ?? []).map((b) => ({
      url: `${SITE}/blog/${b.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }));

    const productRoutes: MetadataRoute.Sitemap = [];
    try {
      let page = 1;
      const limit = 200;
      while (true) {
        const productsRes = await catalogApi.getProducts({ page, limit } as never);
        const items = productsRes.data ?? [];
        for (const p of items) {
          productRoutes.push({
            url: `${SITE}/products/${p.slug}`,
            changeFrequency: 'weekly',
            priority: 0.8,
          });
        }
        if (items.length < limit) break;
        page += 1;
        if (page > 25) break;
      }
    } catch {
      // products optional if API unavailable
    }

    return [
      ...staticRoutes,
      ...discoveryRoutes,
      ...brandRoutes,
      ...collectionRoutes,
      ...categoryRoutes,
      ...blogRoutes,
      ...productRoutes,
    ];
  } catch {
    return staticRoutes;
  }
}
