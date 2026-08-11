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
    { id: 'default-0', message: '🎁 Free Shipping on Eligible Orders', linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 0 },
    { id: 'default-1', message: '🚚 Fast Delivery Across India',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 1 },
    { id: 'default-2', message: '💳 Cash on Delivery Available',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 2 },
    { id: 'default-3', message: '↩ Easy Returns',                      linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 3 },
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
