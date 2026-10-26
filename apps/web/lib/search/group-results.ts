import type { AutocompleteResult } from '@/lib/api-types';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';
import { SEARCH_COLLECTIONS, SEARCH_PLATFORMS } from '@/lib/search/search-constants';

const PRODUCT_LIMIT = 6;
const QUERY_LIMIT = 5;
const CATEGORY_LIMIT = 4;

function matchesQuery(label: string, query: string): boolean {
  return label.toLowerCase().includes(query.toLowerCase());
}

export function searchHref(q: string) {
  return `/search?q=${encodeURIComponent(q)}`;
}

/**
 * Dropdown sections, in the order shoppers use them (Amazon/Flipkart order):
 * query completions first — the cheapest way to a full results page — then
 * the categories the matches are in, brands, and product shortcuts. A
 * correction or a "did you mean" leads, because it changes how everything
 * below it should be read.
 *
 * Never a full results grid: products are capped at a handful, and the
 * product group's "See all" link goes to the results page.
 */
export function groupSearchResults(results: AutocompleteResult, typed: string): SearchResultGroup[] {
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
          suggestionType: 'correction',
        },
      ],
    });
  }

  // The typed query itself is always the first search suggestion, so Enter
  // and a click on the top row do the same thing.
  const querySet = new Set<string>();
  const queries: SearchNavItem[] = [];
  for (const text of [effective, ...results.queries]) {
    const key = text.toLowerCase();
    if (!text || querySet.has(key)) continue;
    querySet.add(key);
    queries.push({
      id: `query-${queries.length}-${key}`,
      type: 'suggestion',
      label: text,
      href: searchHref(text),
      suggestionType: 'query',
    });
    if (queries.length >= QUERY_LIMIT) break;
  }
  if (queries.length) groups.push({ id: 'queries', title: 'Searches', items: queries });

  const curated = SEARCH_COLLECTIONS.filter((c) => matchesQuery(c.label, q)).slice(0, 2);
  const categoryItems: SearchNavItem[] = [
    ...results.categories.map((c) => ({
      id: `category-${c.href}`,
      type: 'collection' as const,
      label: c.name,
      href: c.href,
      subtitle: c.count > 0 ? `${c.count} ${c.count === 1 ? 'product' : 'products'}` : undefined,
      suggestionType: 'category' as const,
    })),
    ...curated
      .filter((c) => !results.categories.some((r) => r.name.toLowerCase() === c.label.toLowerCase()))
      .map((c) => ({
        id: `collection-${c.href}`,
        type: 'collection' as const,
        label: c.label,
        href: c.href,
        suggestionType: 'category' as const,
      })),
  ].slice(0, CATEGORY_LIMIT);
  if (categoryItems.length) groups.push({ id: 'categories', title: 'Categories', items: categoryItems });

  if (results.brands.length) {
    groups.push({
      id: 'brands',
      title: 'Brands',
      items: results.brands.map((b) => ({
        id: `brand-${b.slug}`,
        type: 'brand',
        label: b.name,
        href: b.href,
        suggestionType: 'brand',
      })),
    });
  }

  const platforms = SEARCH_PLATFORMS.filter((p) => matchesQuery(p.label, q)).slice(0, 3);
  if (platforms.length) {
    groups.push({
      id: 'platforms',
      title: 'Platforms',
      items: platforms.map((p) => ({ id: `platform-${p.href}`, type: 'platform', label: p.label, href: p.href })),
    });
  }

  if (results.products.length) {
    groups.push({
      id: 'products',
      title: 'Products',
      items: results.products.slice(0, PRODUCT_LIMIT).map((p) => ({
        id: `product-${p.id}`,
        type: 'product',
        label: p.name,
        href: `/products/${p.slug}`,
        subtitle: p.category?.name ?? undefined,
        product: p,
        badge: p.flags?.featured || p.flags?.bestSeller ? 'bestseller' : undefined,
        suggestionType: 'product',
      })),
      viewAllHref: searchHref(effective),
      viewAllLabel: results.total > 0 ? `See all ${results.total} results` : 'See all results',
    });
  }

  return groups;
}

export function flattenSearchGroups(groups: SearchResultGroup[]): SearchNavItem[] {
  return groups.flatMap((g) => g.items);
}
