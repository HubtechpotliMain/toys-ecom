// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PDPView, ProductViewVariant } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The buy box and the sticky bar on states the live catalogue does not have
 * today (Nov 2026: nothing fully out of stock, nothing low in stock, no
 * reviews) — so the screenshots cannot prove them, and these tests do.
 */

const push = vi.fn();
const addItem = vi.fn();
const toggleWishlist = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/products/test-toy',
}));
vi.mock('@/hooks/use-cart', () => ({
  useCart: () => ({ addItem, isAdding: false, addError: null, resetAddError: vi.fn() }),
}));
vi.mock('@/hooks/use-wishlist', () => ({
  useWishlist: () => ({ isWishlisted: () => false, toggle: toggleWishlist }),
}));
vi.mock('@/hooks/use-compare', () => ({
  useCompare: () => ({ toggle: vi.fn(), hasItem: () => false }),
}));

const { ProductBuyBox } = await import('./ProductBuyBox');
const { ProductStickyBar } = await import('./ProductStickyBar');
const { BOTTOM_OFFSET_VAR } = await import('./purchase-state');

function variant(overrides: Partial<ProductViewVariant['inventory']> = {}): ProductViewVariant {
  return {
    id: 'v1',
    sku: 'SKU-1',
    pricing: { sellingPrice: '400.00', mrp: '500.00', compareAtPrice: '500.00', discountPercent: 20 },
    inventory: { inStock: true, quantity: 50, lowStock: false, maxOrderQty: null, ...overrides },
  } as unknown as ProductViewVariant;
}

function product(v: ProductViewVariant, name = 'House Building Blocks for Kids – Construction & Building Toy Set'): PDPView {
  return {
    id: 'p1',
    slug: 'test-toy',
    general: {
      name,
      brand: { id: 'b1', name: 'Khilona Junction', slug: 'khilona-junction' },
      flags: { bestSeller: false, trending: false, newArrival: false },
      ageMin: 36,
      ageMax: 60,
      shortDescription: null,
    },
    pricing: v.pricing,
    reviews: { summary: { averageRating: 0, reviewCount: 0 } },
    variants: [v],
    media: [],
  } as unknown as PDPView;
}

function selection(v: ProductViewVariant) {
  return {
    selections: {},
    selectedVariant: v,
    selectedVariantId: v.id,
    hasOptions: false,
    selectOption: vi.fn(),
    selectVariant: vi.fn(),
  } as never;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
function render(ui: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(ui);
  });
  return container;
}

type IOCallback = (entries: Array<{ isIntersecting: boolean }>) => void;
let ioCallback: IOCallback | null = null;

beforeEach(() => {
  push.mockReset();
  addItem.mockReset();
  toggleWishlist.mockReset();
  ioCallback = null;
  class FakeIO {
    constructor(cb: IOCallback) {
      ioCallback = cb;
    }
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', FakeIO);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'),
    addEventListener: () => {},
    removeEventListener: () => {},
    // framer-motion still uses the legacy listener API.
    addListener: () => {},
    removeListener: () => {},
  }));
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  vi.unstubAllGlobals();
});

const text = () => container!.textContent ?? '';
const button = (label: string) =>
  [...container!.querySelectorAll('button')].find((b) => b.textContent?.includes(label));

describe('ProductBuyBox', () => {
  it('shows the price row, the saving and the full name in the H1', () => {
    const v = variant();
    render(<ProductBuyBox product={product(v)} selection={selection(v)} quantity={1} onQuantityChange={vi.fn()} />);
    expect(container!.querySelector('h1')?.textContent).toBe(
      'House Building Blocks for Kids – Construction & Building Toy Set',
    );
    expect(text()).toContain('MRP');
    expect(text()).toContain('20% off');
    expect(text()).toContain('You save');
    expect(text()).toContain('Inclusive of all taxes');
    expect(text()).toContain('In stock');
    expect(text()).toContain('Age 3–5 Years');
  });

  it('keeps a " | " title byte-for-byte in the H1 while drawing the bar as a light divider', () => {
    const v = variant();
    const name = 'Classroom Corner Playset for Girls | Teacher Doll & School Desk';
    render(<ProductBuyBox product={product(v, name)} selection={selection(v)} quantity={1} onQuantityChange={vi.fn()} />);
    const h1 = container!.querySelector('h1')!;
    expect(h1.textContent).toBe(name);
    expect(h1.querySelector('.font-light')?.textContent).toBe(' | ');
  });

  it('states a real low-stock count without invented urgency', () => {
    const v = variant({ quantity: 2, lowStock: true });
    render(<ProductBuyBox product={product(v)} selection={selection(v)} quantity={1} onQuantityChange={vi.fn()} />);
    expect(text()).toContain('Only 2 left in stock');
    expect(text()).not.toMatch(/hurry/i);
  });

  it('offers the wishlist, not a dead "Notify me", when out of stock', () => {
    const v = variant({ inStock: false, quantity: 0 });
    render(<ProductBuyBox product={product(v)} selection={selection(v)} quantity={1} onQuantityChange={vi.fn()} />);
    expect(text()).toContain('Out of stock');
    expect(text()).not.toContain('Notify');
    expect(button('Buy Now')).toBeUndefined();
    act(() => button('Save to wishlist')!.click());
    expect(toggleWishlist).toHaveBeenCalledTimes(1);
  });

  it('buys the quantity chosen in the stepper', () => {
    const v = variant();
    render(<ProductBuyBox product={product(v)} selection={selection(v)} quantity={3} onQuantityChange={vi.fn()} />);
    act(() => button('Buy Now')!.click());
    expect(push).toHaveBeenCalledWith('/checkout?buyNowVariantId=v1&buyNowQuantity=3');
  });

  it('shows no discount text when there is no MRP', () => {
    const v = variant();
    (v.pricing as { mrp: string | null }).mrp = null;
    (v.pricing as { compareAtPrice: string | null }).compareAtPrice = null;
    render(<ProductBuyBox product={product(v)} selection={selection(v)} quantity={1} onQuantityChange={vi.fn()} />);
    expect(text()).not.toContain('MRP');
    expect(text()).not.toContain('% off');
    expect(text()).not.toContain('You save');
  });
});

describe('ProductStickyBar', () => {
  it('adds the quantity chosen in the buy box, not a hard-coded 1', () => {
    const v = variant();
    render(<ProductStickyBar product={product(v)} selectedVariantId="v1" quantity={3} />);
    act(() => button('Add to Cart')!.click());
    expect(addItem).toHaveBeenCalledWith({ variantId: 'v1', quantity: 3 });
  });

  it('hides while the in-page buttons are visible and moves the bottom offset with it', () => {
    const v = variant();
    // The bar observes the buy box's button block by id.
    const cta = document.createElement('div');
    cta.id = 'pdp-primary-cta';
    document.body.appendChild(cta);
    render(<ProductStickyBar product={product(v)} selectedVariantId="v1" quantity={1} />);
    const bar = container!.firstElementChild as HTMLElement;
    expect(bar.className).toContain('translate-y-0');
    expect(document.documentElement.style.getPropertyValue(BOTTOM_OFFSET_VAR)).toMatch(/px$/);

    act(() => ioCallback!([{ isIntersecting: true }]));
    expect(bar.className).toContain('translate-y-full');
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(document.documentElement.style.getPropertyValue(BOTTOM_OFFSET_VAR)).toBe(
      'env(safe-area-inset-bottom)',
    );
  });

  it('clears the offset when the product page unmounts', () => {
    const v = variant();
    render(<ProductStickyBar product={product(v)} selectedVariantId="v1" quantity={1} />);
    act(() => root!.unmount());
    root = null;
    expect(document.documentElement.style.getPropertyValue(BOTTOM_OFFSET_VAR)).toBe('');
  });
});
