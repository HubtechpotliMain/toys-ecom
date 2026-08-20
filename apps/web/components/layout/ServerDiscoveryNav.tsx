import { catalogApi } from '@/lib/api';
import { DiscoveryNav } from './DiscoveryNav';
import type { CategoryNode } from '@/lib/api-types';

export async function ServerDiscoveryNav() {
  let categories: CategoryNode[] = [];
  try {
    const res = await catalogApi.getHomepageCategories();
    if (res.data?.enabled && res.data.categories.length > 0) {
      const slugs = res.data.categories.map(c => c.slug);
      const treeRes = await catalogApi.getCategoryTree({ params: { slugs: slugs.join(',') } });
      categories = treeRes.data ?? [];
      
      const orderMap = new Map(slugs.map((slug, i) => [slug, i]));
      categories.sort((a, b) => (orderMap.get(a.slug) ?? 99) - (orderMap.get(b.slug) ?? 99));
    }
  } catch (err) {
    console.error('Failed to fetch category tree for nav', err);
  }

  return <DiscoveryNav categories={categories} />;
}