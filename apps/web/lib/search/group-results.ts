import type { AutocompleteResult } from '@/lib/api-types';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';
import { SEARCH_PLATFORMS } from '@/lib/search/search-constants';

const QUERY_LIMIT = 6;
const SCOPED_LIMIT = 2;

export interface GroupOptions {
  /** Product shortcuts shown. The phone list shows fewer — suggestions come first there. */
  productLimit?: number;
  /**
   * The phone list: at most eight rows, so everything is in reach above the
   * keyboard without scrolling. What was typed, one "in Category" row, up to
   * two more searches (a brand takes one of those places), the products and
   * "see all".
   */
  compact?: boolean;
}

function matchesQuery(label: string, query: string): boolean {
  return label.toLowerCase().includes(query.toLowerCase());
}

export function searchHref(q: string, category?: string) {
  const params = new URLSearchParams({ q });
  if (category) params.set('category', category);
  return `/search?${params.toString()}`;
}

function slugFromHref(href: string) {
  return href.split('?')[0]!.split('/').filter(Boolean).pop() ?? '';
}

/**
 * Suggestion model shared by the phone search screen and the desktop
 * dropdown, in the order they are read (and arrowed through):
 *
 *   did-you-mean → searches → brands → products → "see all"
 *
 * "Searches" is the Flipkart pattern: what you typed, the same query narrowed
 * to the categories most of its matches are in ("gaadi in Remote Control
 * (RC)"), then completions other shoppers ran successfully. Every entry comes
 * from the API's real facets, products and query log — nothing is invented.
 */
export function groupSearchResults(
  results: AutocompleteResult,
  typed: string,
  { productLimit = 5, compact = false }: GroupOptions = {},
): SearchResultGroup[] {
  const brandLimit = compact ? 1 : Infinity;
  const shownBrands = results.brands.slice(0, brandLimit);
  const queryLimit = compact ? 4 - shownBrands.length - (results.didYouMean ? 1 : 0) : QUERY_LIMIT;
  const scopedLimit = compact ? 1 : SCOPED_LIMIT;
  const q = typed.trim();
  const groups: SearchResultGroup[] = [];
  const effective = results.correctedQuery ?? q;

  if (results.didYouMean) {
    groups.push({
      id: 'did-you-mean',
      title: 'Did you mean',
      items: [
        {
          id: 'did-you-mean-0',
          type: 'suggestion',
          label: results.didYouMean,
          href: searchHref(results.didYouMean),
          fillText: results.didYouMean,
          suggestionType: 'correction',
        },
      ],
    });
  }

  const thumbFor = (categoryName: string) =>
    results.products.find((p) => p.category?.name?.trim().toLowerCase() === categoryName.toLowerCase())?.thumbnailUrl ?? null;

  const queries: SearchNavItem[] = [];
  const seen = new Set<string>();
  const push = (item: SearchNavItem) => {
    const key = `${item.label.toLowerCase()}|${item.scope ?? ''}`;
    if (seen.has(key) || queries.length >= queryLimit) return;
    seen.add(key);
    queries.push(item);
  };
  if (effective) {
    push({
      id: 'query-typed',
      type: 'suggestion',
      label: effective,
      href: searchHref(effective),
      fillText: effective,
      thumbnailUrl: results.products[0]?.thumbnailUrl ?? null,
      suggestionType: 'query',
    });
    if (results.total > 0) {
      for (const c of results.categories.filter((c) => c.count > 0).slice(0, scopedLimit)) {
        push({
          id: `query-scoped-${slugFromHref(c.href)}`,
          type: 'suggestion',
          label: effective,
          scope: c.name,
          href: searchHref(effective, slugFromHref(c.href)),
          fillText: effective,
          thumbnailUrl: thumbFor(c.name),
          suggestionType: 'category',
        });
      }
    }
  }
  results.queries.forEach((text, i) =>
    push({
      id: `query-${i}-${text.toLowerCase()}`,
      type: 'suggestion',
      label: text,
      href: searchHref(text),
      fillText: text,
      suggestionType: 'query',
    }),
  );
  if (queries.length) groups.push({ id: 'queries', title: 'Searches', items: queries });

  const brandsAndPlatforms: SearchNavItem[] = [
    ...shownBrands.map((b) => ({
      id: `brand-${b.slug}`,
      type: 'brand' as const,
      label: b.name,
      href: b.href,
      suggestionType: 'brand' as const,
    })),
    ...SEARCH_PLATFORMS.filter((p) => !compact && q.length >= 3 && matchesQuery(p.label, q))
      .slice(0, 2)
      .map((p) => ({ id: `platform-${p.href}`, type: 'platform' as const, label: p.label, href: p.href })),
  ];
  if (brandsAndPlatforms.length) groups.push({ id: 'brands', title: 'Brands', items: brandsAndPlatforms });

  if (results.products.length && productLimit > 0) {
    groups.push({
      id: 'products',
      title: 'Products',
      items: results.products.slice(0, productLimit).map((p) => ({
        id: `product-${p.id}`,
        type: 'product',
        label: p.name,
        href: `/products/${p.slug}`,
        subtitle: p.category?.name?.trim() || undefined,
        product: p,
        // Sales-backed only; "featured" is a pick, not a bestseller.
        badge: p.flags?.bestSeller ? 'bestseller' : undefined,
        suggestionType: 'product',
      })),
    });
  }

  if (results.total > 0 && effective) {
    groups.push({
      id: 'view-all',
      title: 'All results',
      items: [
        {
          id: 'view-all',
          type: 'view-all',
          label: results.total === 1 ? `See 1 result for “${effective}”` : `See all ${results.total} results for “${effective}”`,
          href: searchHref(effective),
          suggestionType: 'query',
        },
      ],
    });
  }

  return groups;
}

export function flattenSearchGroups(groups: SearchResultGroup[]): SearchNavItem[] {
  return groups.flatMap((g) => g.items);
}
