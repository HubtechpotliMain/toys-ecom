// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchView } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const renders = new Map<string, number>();

// Stand-ins for the real card and skeleton: the grid's own behaviour is under test.
vi.mock('./card', () => ({
  BoardingPassProductCard: ({ product, deferRender }: { product: { id: string }; deferRender?: boolean }) => {
    renders.set(product.id, (renders.get(product.id) ?? 0) + 1);
    return <div data-card={product.id} data-defer={deferRender ? '1' : '0'} />;
  },
}));
vi.mock('./card/ProductCardSkeleton', () => ({
  ProductCardSkeleton: ({ variant, quiet, className }: { variant?: string; quiet?: boolean; className?: string }) => (
    <div data-skeleton={variant} data-quiet={quiet ? '1' : '0'} className={className} />
  ),
}));

import { toProductCardProduct } from '@/lib/product-view/adapters';
import { ProductGrid } from './ProductGrid';

const view = (n: number) =>
  ({
    id: `p${n}`,
    slug: `toy-${n}`,
    name: `Toy ${n}`,
    brand: null,
    category: { id: 'c', name: 'Cars', slug: 'cars' },
    thumbnailUrl: null,
    pricing: { sellingPrice: '100.00', mrp: '120.00', compareAtPrice: '120.00', currency: 'INR', discountPercent: 17 },
    inStock: true,
    flags: {},
    averageRating: null,
    reviewCount: 0,
  }) as unknown as SearchView;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  renders.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ProductGrid', () => {
  it('gives a product the same card data every time it is asked', () => {
    const product = view(1);
    expect(toProductCardProduct(product)).toBe(toProductCardProduct(product));
    expect(toProductCardProduct(view(1))).not.toBe(toProductCardProduct(product));
  });

  it('does not render the cards already on the page again when a batch is appended', () => {
    const first = [view(1), view(2), view(3), view(4)];
    act(() => root.render(<ProductGrid products={first} />));
    expect([...renders.values()]).toEqual([1, 1, 1, 1]);

    // The list hook appends: a new array holding the same product objects, then the new ones.
    const more = first.concat([view(5), view(6)]);
    act(() => root.render(<ProductGrid products={more} />));
    expect(container.querySelectorAll('[data-card]')).toHaveLength(6);
    expect(renders.get('p1')).toBe(1);
    expect(renders.get('p4')).toBe(1);
    expect(renders.get('p5')).toBe(1);
  });

  it('does not render them again when only the number of placeholders changes', () => {
    const items = [view(1), view(2)];
    act(() => root.render(<ProductGrid products={items} pendingCount={4} />));
    act(() => root.render(<ProductGrid products={items} pendingCount={2} />));
    expect(renders.get('p1')).toBe(1);
    expect(container.querySelectorAll('[data-skeleton]')).toHaveLength(2);
  });

  it('puts placeholders for the next batch inside the same grid, after the products, in the card’s own shape', () => {
    act(() => root.render(<ProductGrid products={[view(1), view(2)]} pendingCount={3} variant="catalog" />));
    const grid = container.firstElementChild!;
    const kinds = [...grid.children].map((el) => (el.hasAttribute('data-card') ? 'card' : 'skeleton'));
    expect(kinds).toEqual(['card', 'card', 'skeleton', 'skeleton', 'skeleton']);
    expect(grid.querySelector('[data-skeleton]')!.getAttribute('data-skeleton')).toBe('catalog');

    act(() => root.render(<ProductGrid products={[view(1), view(2)]} pendingCount={1} layout="list" />));
    expect(container.querySelector('[data-skeleton]')!.getAttribute('data-skeleton')).toBe('list');
  });

  it('swaps a placeholder for the product that takes its place, instead of pushing placeholders down', () => {
    const two = [view(1), view(2)];
    act(() => root.render(<ProductGrid products={two} pendingCount={2} />));
    const grid = container.firstElementChild!;
    const [slot2, slot3] = [grid.children[2]!, grid.children[3]!];
    // The batch lands: products 3 and 4 arrive, two more are still to come.
    act(() => root.render(<ProductGrid products={two.concat([view(3), view(4)])} pendingCount={2} />));
    // The old placeholder nodes are gone from the page (not moved to the end,
    // where the browser's scroll position used to follow them).
    expect(slot2.isConnected).toBe(false);
    expect(slot3.isConnected).toBe(false);
    expect(grid.children[2]!.getAttribute('data-card')).toBe('p3');
    expect(grid.children[4]!.hasAttribute('data-skeleton')).toBe(true);
  });

  it('keeps placeholders still and skippable: no moving shimmer, and the browser may leave off-screen ones undrawn', () => {
    act(() => root.render(<ProductGrid products={[view(1)]} pendingCount={2} />));
    for (const el of container.querySelectorAll('[data-skeleton]')) {
      expect(el.getAttribute('data-quiet')).toBe('1');
      expect(el.className).toContain('cv-auto-card');
    }
  });

  it('renders no placeholders by default and nothing at all for an empty list', () => {
    act(() => root.render(<ProductGrid products={[view(1)]} />));
    expect(container.querySelector('[data-skeleton]')).toBeNull();
    act(() => root.render(<ProductGrid products={[]} pendingCount={4} />));
    expect(container.innerHTML).toBe('');
  });

  it('lets the browser skip off-screen cards (all but the first eight)', () => {
    act(() => root.render(<ProductGrid products={Array.from({ length: 10 }, (_, i) => view(i + 1))} />));
    const deferred = [...container.querySelectorAll('[data-card]')].map((el) => el.getAttribute('data-defer'));
    expect(deferred).toEqual(['0', '0', '0', '0', '0', '0', '0', '0', '1', '1']);
  });
});
