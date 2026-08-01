import { catalogApi, discoveryApi, cmsApi } from './api';
import type { HomepageData } from './api-types';
import type { DiscoveryNavTree } from './api-types';
import type { HomepageBannersPayload } from '@repo/types';
import { coerceCardViews } from '@/lib/product-view/adapters';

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
  trustedBrands: null,
  chooseYourAdventure: null,
};

const EMPTY_BANNERS: HomepageBannersPayload = {
  slots: [],
  byPosition: {},
  trainAnimation: { enabled: true, defaultDelayMs: 0 },
};

export async function getHomepageData(): Promise<HomepageData> {
  try {
    const res = await catalogApi.getHomepage();
    const data = res.data;
    if (!data) return EMPTY_HOMEPAGE;
    return {
      ...EMPTY_HOMEPAGE,
      ...data,
      featuredProducts: coerceCardViews(data.featuredProducts),
      bestSellers: coerceCardViews(data.bestSellers),
      newArrivals: coerceCardViews(data.newArrivals),
      trendingProducts: coerceCardViews(data.trendingProducts),
      shopByCategory: data.shopByCategory ?? null,
      trustedBrands: data.trustedBrands ?? null,
      chooseYourAdventure: data.chooseYourAdventure ?? null,
    };
  } catch {
    return EMPTY_HOMEPAGE;
  }
}

export async function getHomepageBanners(): Promise<HomepageBannersPayload> {
  try {
    const res = await cmsApi.getHomepageBanners();
    return res.data ?? EMPTY_BANNERS;
  } catch {
    return EMPTY_BANNERS;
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
