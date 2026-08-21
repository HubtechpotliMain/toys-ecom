import { catalogApi } from '@/lib/api';
import { DiscoveryNav } from './DiscoveryNav';
import type { CategoryNode } from '@/lib/api-types';

export async function ServerDiscoveryNav() {
  let categories: CategoryNode[] = [];
  try {
    const res = await catalogApi.getHeaderCategoryNavigation();
    categories = res.data?.enabled ? res.data.categories : [];
  } catch (err) {
    console.error('Failed to fetch header category navigation', err);
  }

  return <DiscoveryNav categories={categories} />;
}