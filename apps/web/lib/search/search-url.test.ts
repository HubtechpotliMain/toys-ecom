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

