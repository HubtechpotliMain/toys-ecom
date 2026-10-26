import { describe, expect, it } from 'vitest';
import { flattenSearchGroups, groupSearchResults, searchHref } from './group-results';
import { activeFilterCount, activePriceBucket, priceLabel } from './search-filters';
import type { AutocompleteResult } from '@/lib/api-types';

const product = (id: string, category: string, thumb: string | null = `https://img/${id}.jpg`) =>
  ({
    id,
    slug: `slug-${id}`,
    name: `Product ${id}`,
    category: { id: 'c', name: category, slug: 'c' },
    thumbnailUrl: thumb,
    pricing: { sellingPrice: 199, mrp: 299 },
    flags: {},
  }) as never;

const base: AutocompleteResult = {
  query: 'gaadi',
  correctedQuery: null,
  didYouMean: null,
  queries: ['gaadi toy', 'gaadi remote'],
  categories: [
    { name: 'Remote Control (RC)', href: '/categories/remote-control-rc', count: 31, kind: 'category' },
    { name: 'Diecast Toys', href: '/categories/diecast-toys', count: 29, kind: 'category' },
    { name: 'Action Figures', href: '/categories/action-figures', count: 21, kind: 'category' },
  ],
  brands: [],
  products: [product('1', 'Remote Control (RC)'), product('2', 'Diecast Toys'), product('3', 'Outdoor & Sports')],
  total: 99,
  engine: 'meilisearch',
  degraded: false,
};

describe('groupSearchResults', () => {
  it('orders searches → products → see all, the way they are read and arrowed through', () => {
    expect(groupSearchResults(base, 'gaadi').map((g) => g.id)).toEqual(['queries', 'products', 'view-all']);
  });

  it('offers the typed query, then the same query narrowed to its top two categories (Flipkart "in …")', () => {
    const [queries] = groupSearchResults(base, 'gaadi');
    expect(queries!.items.slice(0, 3).map((i) => [i.label, i.scope ?? null, i.href])).toEqual([
      ['gaadi', null, '/search?q=gaadi'],
      ['gaadi', 'Remote Control (RC)', '/search?q=gaadi&category=remote-control-rc'],
      ['gaadi', 'Diecast Toys', '/search?q=gaadi&category=diecast-toys'],
    ]);
    // A scoped row uses a real product image from that category.
    expect(queries!.items[1]!.thumbnailUrl).toBe('https://img/1.jpg');
    // Completions follow, and each can be copied into the box.
    expect(queries!.items.slice(3).map((i) => i.label)).toEqual(['gaadi toy', 'gaadi remote']);
    expect(queries!.items.every((i) => i.fillText)).toBe(true);
  });

  it('never scopes a query to a category when nothing matched', () => {
    const [queries] = groupSearchResults({ ...base, total: 0, products: [], queries: [] }, 'gaadi');
    expect(queries!.items).toHaveLength(1);
    expect(queries!.items[0]!.scope).toBeUndefined();
  });

  it('respects the product limit for the layout (phones show fewer)', () => {
    const groups = groupSearchResults(base, 'gaadi', { productLimit: 2 });
    expect(groups.find((g) => g.id === 'products')!.items).toHaveLength(2);
  });

  it('has a keyboard-reachable "see all" row with the real total', () => {
    const items = flattenSearchGroups(groupSearchResults(base, 'gaadi'));
    expect(items.at(-1)).toMatchObject({ type: 'view-all', label: 'See all 99 results for “gaadi”', href: '/search?q=gaadi' });
  });

  it('searches the corrected word when a correction was applied', () => {
    const groups = groupSearchResults({ ...base, correctedQuery: 'puzzle' }, 'puzle');
    expect(groups[0]!.items[0]).toMatchObject({ label: 'puzzle', href: '/search?q=puzzle' });
    expect(groups.find((g) => g.id === 'view-all')!.items[0]!.href).toBe('/search?q=puzzle');
  });

  it('leads with a low-confidence "did you mean" row', () => {
    const groups = groupSearchResults({ ...base, didYouMean: 'teddy bear', total: 0, products: [] }, 'tedy bear');
    expect(groups[0]).toMatchObject({ id: 'did-you-mean' });
    expect(groups[0]!.items[0]).toMatchObject({ suggestionType: 'correction', href: searchHref('teddy bear') });
  });
});

describe('search filters', () => {
  it('recognises the selected price bucket from the URL', () => {
    expect(activePriceBucket({ maxPrice: '250' })?.label).toBe('Under ₹250');
    expect(activePriceBucket({ minPrice: '500', maxPrice: '1000' })?.id).toBe('500-1000');
    expect(activePriceBucket({ minPrice: '123' })).toBeNull();
    expect(priceLabel({ minPrice: '123' })).toBe('Over ₹123');
  });

  it('counts applied filters, not sort or page', () => {
    expect(activeFilterCount({ q: 'x', sort: 'price_asc', page: '2' })).toBe(0);
    expect(activeFilterCount({ q: 'x', category: 'a', minPrice: '1', maxPrice: '2', age: '3-5-years', inStock: '1' })).toBe(4);
  });
});
