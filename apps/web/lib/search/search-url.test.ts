import { describe, expect, it } from 'vitest';
import { buildSearchHref, pageNumber, priceParam, readSearchParams } from './search-url';
import { groupSearchResults } from './group-results';
import type { AutocompleteResult } from '@/lib/api-types';

describe('buildSearchHref', () => {
  const state = { q: 'rc car', sort: 'price_asc', brand: 'aiko', page: '3' };

  it('keeps every other param when one control changes, and resets the page', () => {
    expect(buildSearchHref(state, { category: 'remote-control-rc' })).toBe(
      '/search?q=rc+car&sort=price_asc&brand=aiko&category=remote-control-rc',
    );
  });

  it('keeps filters when paging', () => {
    expect(buildSearchHref(state, { page: '4' })).toBe('/search?q=rc+car&sort=price_asc&brand=aiko&page=4');
  });

  it('drops defaults and removed params', () => {
    expect(buildSearchHref(state, { sort: 'relevance', brand: null })).toBe('/search?q=rc+car');
    expect(buildSearchHref({ q: 'x', page: '2' }, { page: '1' })).toBe('/search?q=x');
  });

  it('never carries "search exactly" over to a new query', () => {
    expect(buildSearchHref({ q: 'puzle', exact: '1' }, { q: 'puzzle' })).toBe('/search?q=puzzle');
    expect(buildSearchHref({ q: 'puzzle' }, { q: 'puzle', exact: '1' })).toBe('/search?q=puzle&exact=1');
  });

  it('reads only known params, first value, bounded length', () => {
    expect(readSearchParams({ q: ['a', 'b'], evil: 'x', brand: 'y'.repeat(500) })).toEqual({ q: 'a' });
  });

  it('validates page and price', () => {
    expect(pageNumber('0')).toBe(1);
    expect(pageNumber('2.5')).toBe(1);
    expect(pageNumber('7')).toBe(7);
    expect(priceParam('-5')).toBeUndefined();
    expect(priceParam('abc')).toBeUndefined();
    expect(priceParam('499')).toBe(499);
  });
});

describe('groupSearchResults', () => {
  const base: AutocompleteResult = {
    query: 'puz',
    correctedQuery: null,
    didYouMean: null,
    queries: ['puzzle for kids', 'puz'],
    categories: [{ name: 'Learning Board Puzzle', href: '/categories/edu/learning-board-puzzle', count: 15, kind: 'subcategory' }],
    brands: [],
    products: [
      { id: 'p1', slug: 'cube', name: 'Cube Puzzle', pricing: { sellingPrice: 199 }, flags: {} } as never,
    ],
    total: 26,
    engine: 'meilisearch',
    degraded: false,
  };

  it('puts the typed query first, then completions, categories and products — never a full grid', () => {
    const groups = groupSearchResults(base, 'puz');
    expect(groups.map((g) => g.id)).toEqual(['queries', 'categories', 'products']);
    expect(groups[0]!.items.map((i) => i.label)).toEqual(['puz', 'puzzle for kids']);
    expect(groups[1]!.items[0]).toMatchObject({ href: '/categories/edu/learning-board-puzzle', subtitle: '15 products' });
    const products = groups.find((g) => g.id === 'products')!;
    expect(products.viewAllLabel).toBe('See all 26 results');
    expect(products.items[0]!.href).toBe('/products/cube');
  });

  it('leads with the correction and searches the corrected word', () => {
    const groups = groupSearchResults({ ...base, correctedQuery: 'puzzle', didYouMean: null }, 'puzle');
    expect(groups[0]!.items[0]!.label).toBe('puzzle');
    expect(groups.find((g) => g.id === 'products')!.viewAllHref).toBe('/search?q=puzzle');
  });

  it('offers a low-confidence correction as its own row', () => {
    const groups = groupSearchResults({ ...base, didYouMean: 'teddy bear' }, 'tedy bear');
    expect(groups[0]).toMatchObject({ id: 'did-you-mean' });
    expect(groups[0]!.items[0]).toMatchObject({ suggestionType: 'correction', href: '/search?q=teddy%20bear' });
  });
});
