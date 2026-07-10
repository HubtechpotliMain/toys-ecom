'use client';

import { SearchHistory } from '@/components/search/overlay/SearchHistory';
import { TrendingSearches } from '@/components/search/overlay/TrendingSearches';
import { SearchShopByPassion } from '@/components/search/overlay/SearchShopByPassion';
import { SearchByAge } from '@/components/search/overlay/SearchByAge';
import { BrandSuggestions } from '@/components/search/overlay/BrandSuggestions';
import { RecentlyViewedSection } from '@/components/search/overlay/RecentlyViewedSection';
import type { ProductListItem } from '@repo/types';

interface EmptyStateProps {
  trending: string[];
  recentSearches: string[];
  recentlyViewed: ProductListItem[];
  activeId: string | null;
  onSelectQuery: (query: string) => void;
  onRecentChange: (items: string[]) => void;
  onNavigate: () => void;
  getItemId: (key: string, prefix: string) => string;
}

export function EmptyState({
  trending,
  recentSearches,
  recentlyViewed,
  activeId,
  onSelectQuery,
  onRecentChange,
  onNavigate,
  getItemId,
}: EmptyStateProps) {
  return (
    <div className="space-y-8">
      <SearchHistory
        items={recentSearches}
        activeId={activeId}
        onSelect={onSelectQuery}
        onChange={onRecentChange}
        getItemId={(q) => getItemId(q, 'history')}
      />
      <TrendingSearches
        items={trending}
        activeId={activeId}
        onSelect={onSelectQuery}
        getItemId={(q) => getItemId(q, 'trending')}
      />
      <SearchShopByPassion
        onNavigate={onNavigate}
        activeId={activeId}
        getItemId={(href) => getItemId(href, 'passion')}
      />
      <SearchByAge
        onNavigate={onNavigate}
        activeId={activeId}
        getItemId={(href) => getItemId(href, 'age')}
      />
      <BrandSuggestions
        onNavigate={onNavigate}
        activeId={activeId}
        getItemId={(href) => getItemId(href, 'brand')}
      />
      <RecentlyViewedSection
        products={recentlyViewed}
        onNavigate={onNavigate}
        activeId={activeId}
        getItemId={(id) => getItemId(id, 'recent')}
      />
    </div>
  );
}
