import type { SearchResult } from '@/lib/api-types';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';
import { SEARCH_COLLECTIONS, SEARCH_PLATFORMS } from '@/lib/search/search-constants';

const LIMIT = 5;

function matchesQuery(label: string, query: string): boolean {
  return label.toLowerCase().includes(query.toLowerCase());
}

export function groupSearchResults(results: SearchResult, query: string): SearchResultGroup[] {
  const q = query.trim();
  const groups: SearchResultGroup[] = [];

  if (results.products.length > 0) {
    groups.push({
      id: 'products',
      title: 'Products',
      items: results.products.slice(0, LIMIT).map((p) => ({
        id: `product-${p.id}`,
        type: 'product',
        label: p.name,
        href: `/products/${p.slug}`,
        subtitle: p.brand?.name ?? undefined,
        product: p,
        badge: p.flags.featured || p.flags.bestSeller ? 'bestseller' : undefined,
      })),
      viewAllHref: `/search?q=${encodeURIComponent(q)}`,
    });
  }

  const collections = SEARCH_COLLECTIONS.filter((c) => matchesQuery(c.label, q)).slice(0, LIMIT);
  const categoryItems = results.categories.slice(0, LIMIT).map((c) => ({
    id: `category-${c.id}`,
    type: 'collection' as const,
    label: c.name,
    href: `/categories/${c.slug}`,
  }));

  const mergedCollections = [
    ...collections.map((c) => ({
      id: `collection-${c.href}`,
      type: 'collection' as const,
      label: c.label,
      href: c.href,
    })),
    ...categoryItems.filter((ci) => !collections.some((c) => c.label.toLowerCase() === ci.label.toLowerCase())),
  ].slice(0, LIMIT);

  if (mergedCollections.length > 0) {
    groups.push({
      id: 'collections',
      title: 'Collections',
      items: mergedCollections,
      viewAllHref: `/search?q=${encodeURIComponent(q)}`,
    });
  }

  if (results.brands.length > 0) {
    groups.push({
      id: 'brands',
      title: 'Brands',
      items: results.brands.slice(0, LIMIT).map((b) => ({
        id: `brand-${b.id}`,
        type: 'brand',
        label: b.name,
        href: `/brands/${b.slug}`,
      })),
      viewAllHref: `/search?q=${encodeURIComponent(q)}`,
    });
  }

  const platforms = SEARCH_PLATFORMS.filter((p) => matchesQuery(p.label, q)).slice(0, LIMIT);
  if (platforms.length > 0) {
    groups.push({
      id: 'platforms',
      title: 'Platforms',
      items: platforms.map((p) => ({
        id: `platform-${p.href}`,
        type: 'platform',
        label: p.label,
        href: p.href,
      })),
    });
  }

  const suggestions = results.suggestions
    .filter((s) => s.toLowerCase() !== q.toLowerCase())
    .slice(0, LIMIT);
  if (suggestions.length > 0) {
    groups.push({
      id: 'suggestions',
      title: 'Suggestions',
      items: suggestions.map((s, i) => ({
        id: `suggestion-${i}-${s}`,
        type: 'suggestion',
        label: s,
        href: `/search?q=${encodeURIComponent(s)}`,
      })),
    });
  }

  return groups;
}

export function flattenSearchGroups(groups: SearchResultGroup[]): SearchNavItem[] {
  return groups.flatMap((g) => g.items);
}
