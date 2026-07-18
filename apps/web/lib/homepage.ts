import { catalogApi, discoveryApi } from './api';
import type { HomepageData } from './api-types';
import type { DiscoveryNavTree } from './api-types';

const EMPTY_HOMEPAGE: HomepageData = {
  banners: [],
  hero: [],
  sections: [],
  categories: [],
  brands: [],
  collections: [],
  featuredProducts: [],
  bestSellers: [],
  newArrivals: [],
  trendingProducts: [],
  featuredReviews: [],
  announcements: [
    'Free shipping on orders above ₹999',
    'Cash on Delivery available',
    'Easy 7-day returns',
    'Same day dispatch on select items',
  ],
  shopByCategory: null,
};

export async function getHomepageData(): Promise<HomepageData> {
  try {
    const res = await catalogApi.getHomepage();
    const data = res.data;
    if (!data) return EMPTY_HOMEPAGE;
    return {
      ...EMPTY_HOMEPAGE,
      ...data,
      shopByCategory: data.shopByCategory ?? null,
    };
  } catch {
    return EMPTY_HOMEPAGE;
  }
}

export async function getDiscoveryNav(): Promise<DiscoveryNavTree | null> {
  try {
    const res = await discoveryApi.getNav();
    return res.data ?? null;
  } catch {
    return null;
  }
}
