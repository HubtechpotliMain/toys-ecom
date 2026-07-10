import type { ProductListItem } from '@repo/types';

const RECENTLY_VIEWED_KEY = 'kj_recently_viewed';
const MAX_RECENTLY_VIEWED = 8;

export function loadRecentlyViewed(): ProductListItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) ?? '[]') as ProductListItem[];
  } catch {
    return [];
  }
}

export function trackRecentlyViewed(product: ProductListItem): void {
  if (typeof window === 'undefined') return;
  const current = loadRecentlyViewed().filter((p) => p.id !== product.id);
  current.unshift(product);
  localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(current.slice(0, MAX_RECENTLY_VIEWED)));
}
