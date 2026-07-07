import { catalogApi } from './api';
import type { HomepageData } from './api-types';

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
};

export async function getHomepageData(): Promise<HomepageData> {
  try {
    const res = await catalogApi.getHomepage();
    return res.data ?? EMPTY_HOMEPAGE;
  } catch {
    return EMPTY_HOMEPAGE;
  }
}
