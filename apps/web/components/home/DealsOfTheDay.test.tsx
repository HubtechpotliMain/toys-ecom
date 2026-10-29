/**
 * @vitest-environment jsdom
 *
 * The section used to show a clock counting down to local midnight, every day,
 * unrelated to any real offer. That is false urgency; it must not come back.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock('@/components/products/ProductCard', () => ({
  ProductCard: ({ product }: { product: { id: string } }) => <div data-testid="card">{product.id}</div>,
}));
vi.mock('@/lib/product-view/adapters', () => ({ toProductCardProduct: (p: unknown) => p }));

const deal = (id: string, price: number, compare: number) =>
  ({ id, pricing: { sellingPrice: String(price), compareAtPrice: String(compare) } }) as never;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

describe('DealsOfTheDay', () => {
  it('shows genuinely discounted products without any countdown', async () => {
    vi.useFakeTimers();
    const { DealsOfTheDay } = await import('./DealsOfTheDay');
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<DealsOfTheDay products={[deal('a', 80, 100), deal('b', 100, 100), deal('c', 50, 100)]} />);
    });
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    vi.useRealTimers();

    const text = host.textContent ?? '';
    expect(text).toContain('Top Deals');
    expect(text).not.toMatch(/\d{2}:\d{2}:\d{2}/);
    expect(host.querySelector('[aria-label^="Time remaining"]')).toBeNull();
    // only products with compareAtPrice > price, biggest discount first
    expect([...host.querySelectorAll('[data-testid=card]')].map((n) => n.textContent)).toEqual(['c', 'a']);
  });
});
