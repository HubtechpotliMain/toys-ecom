// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Cart } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The cart summary is now the same panel checkout renders. These pin that:
 * the figures the API supplied are shown verbatim, the total outweighs every
 * other line, and the panel adds no surface of its own inside the section.
 *
 * The local API cannot be run here, so this is where a populated cart is
 * actually exercised — the browser only ever shows the loading skeleton.
 */

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock('@/components/cart/AvailableCoupons', () => ({ AvailableCoupons: () => null }));

import { CartSummary } from './CartSummary';

const CART = {
  id: 'c1',
  items: [],
  savedItems: [],
  itemCount: 1,
  subtotal: '1121.00',
  appliedCoupon: { code: 'FLAT100', discountAmount: '100.00' },
  totals: {
    mrp: '1249.00',
    productDiscount: '128.00',
    couponDiscount: '100.00',
    shipping: '0.00',
    giftWrap: '0.00',
    tax: '155.75',
    grandTotal: '1021.00',
    savings: '228.00',
    subtotal: '1121.00',
    freeShippingThreshold: 999,
    amountToFreeShipping: 0,
    couponError: null,
  },
} as unknown as Cart;

let container: HTMLDivElement;
let root: Root;

function render(ui: React.ReactElement) {
  act(() => root.render(ui));
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('CartSummary', () => {
  it('shows every figure the API supplied, unchanged', () => {
    render(<CartSummary cart={CART} />);
    const text = container.textContent ?? '';
    expect(text).toContain('₹1,249'); // MRP
    expect(text).toContain('-₹128'); // product discount
    expect(text).toContain('-₹100'); // coupon
    expect(text).toContain('FREE'); // shipping
    expect(text).toContain('₹1,021'); // total
    expect(text).toContain('You save ₹228 on this order');
    expect(text).toContain('Inclusive of all taxes (GST ₹155.75)');
  });

  it('names the applied coupon and offers a way to drop it', () => {
    const onRemoveCoupon = vi.fn();
    render(<CartSummary cart={CART} onApplyCoupon={() => {}} onRemoveCoupon={onRemoveCoupon} />);
    expect(container.textContent).toContain('FLAT100 applied');
    const remove = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove coupon FLAT100"]',
    );
    expect(remove).not.toBeNull();
    act(() => remove!.click());
    expect(onRemoveCoupon).toHaveBeenCalledTimes(1);
  });

  it('draws exactly one surface — the section, never a card inside it', () => {
    render(<CartSummary cart={CART} />);
    const section = container.querySelector('section')!;
    const nested = [...section.querySelectorAll('*')].filter((el) =>
      /(^|\s)(rounded-friendly|shadow-soft|shadow-floating)(\s|$)/.test(
        el.className?.toString() ?? '',
      ),
    );
    expect(nested).toEqual([]);
  });

  it('leads to checkout, and can be told not to', () => {
    render(<CartSummary cart={CART} />);
    expect(container.querySelector('a[href="/checkout"]')).not.toBeNull();

    act(() => root.render(<CartSummary cart={CART} showCheckout={false} />));
    expect(container.querySelector('a[href="/checkout"]')).toBeNull();
  });

  it('states free delivery as a sentence once it is earned, with no meter', () => {
    render(<CartSummary cart={CART} />);
    expect(container.textContent).toContain('Free delivery applied');
    // The qualified state has nothing left to progress towards, so the bar
    // that used to shout here is gone entirely.
    expect(container.textContent).not.toContain('for free delivery');
  });

  it('shows the ₹49 delivery fee and how much more unlocks free delivery below ₹300', () => {
    const below: Cart = {
      ...CART,
      totals: {
        ...CART.totals!,
        subtotal: '299.00',
        shipping: '49.00',
        grandTotal: '348.00',
        freeShippingThreshold: 300,
        amountToFreeShipping: 1,
      },
    };
    render(<CartSummary cart={below} />);
    expect(container.textContent).toContain('Delivery₹49');
    expect(container.textContent).toMatch(/Add\s*₹1\s*more for free delivery/);
  });

  it('lists the payment handling fee as its own line only when the server priced COD', () => {
    const cod: Cart = {
      ...CART,
      totals: { ...CART.totals!, codFee: '10.00', grandTotal: '510.00' },
    };
    render(<CartSummary cart={cod} />);
    expect(container.textContent).toContain('Payment handling fee₹10');

    act(() => root.render(<CartSummary cart={{ ...CART, totals: { ...CART.totals!, codFee: '0.00' } }} />));
    expect(container.textContent).not.toContain('Payment handling fee');
  });
});
