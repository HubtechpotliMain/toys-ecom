import type { CardView, SearchView } from '@repo/types';
import { searchViewToCardView } from '@/lib/product-view/adapters';

const RECENTLY_VIEWED_KEY = 'kj_recently_viewed';
const MAX_RECENTLY_VIEWED = 8;

function isCardLike(value: unknown): value is CardView | SearchView {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.slug === 'string' &&
    typeof v.name === 'string' &&
    v.pricing != null &&
    typeof v.pricing === 'object' &&
    typeof (v.pricing as { sellingPrice?: unknown }).sellingPrice === 'string'
  );
}

function normalizeCardView(product: CardView | SearchView): CardView {
  return 'category' in product ? searchViewToCardView(product) : product;
}

export function loadRecentlyViewed(): CardView[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    const cards = raw.filter(isCardLike).map(normalizeCardView);
    // Drop legacy ProductListItem blobs (flat basePrice/imageUrl) silently
    if (cards.length !== raw.length) {
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(cards.slice(0, MAX_RECENTLY_VIEWED)));
    }
    return cards.slice(0, MAX_RECENTLY_VIEWED);
  } catch {
    return [];
  }
}

export function trackRecentlyViewed(product: CardView | SearchView): void {
  if (typeof window === 'undefined') return;
  const card = normalizeCardView(product);
  const current = loadRecentlyViewed().filter((p) => p.id !== card.id);
  current.unshift(card);
  localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(current.slice(0, MAX_RECENTLY_VIEWED)));
}
