// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OrderRow, type OrderRowData } from './OrderRow';
import { StatusPill, StatusText, statusTone } from './ui/status';

// Without this React treats act() as a no-op and warns; state updates would
// then be asserted before they had flushed.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The account redesign is verified here rather than in the browser: this
 * checkout's `next dev` serves stale compiled modules (an HMR update can
 * replace a fresh module with an older copy mid-session), so a DOM read in
 * the dev server is not evidence about the code on disk.
 *
 * What matters about these rows is that they never show a customer a raw
 * backend token, never print an unformatted amount, and keep every
 * variable-length string clamped — the three things that produced the
 * sideways-scrolling mobile account page.
 */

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

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

const order = (over: Partial<OrderRowData> = {}): OrderRowData => ({
  id: 'o1',
  orderNumber: 'ORD-20261007-0086',
  status: 'pending',
  totalAmount: '1021.00',
  createdAt: '2026-10-07T11:34:00.000Z',
  items: [{ productName: 'Building Blocks Set for Kids', imageUrl: null, quantity: 1 }],
  ...over,
});

describe('OrderRow', () => {
  it('shows order number, grouped amount and a human status', () => {
    const el = render(<OrderRow order={order()} />);
    const text = el.textContent ?? '';
    expect(text).toContain('#ORD-20261007-0086');
    // en-IN grouping, via formatPrice — not a hand-written ₹1021.
    expect(text).toContain('₹1,021');
    expect(text).toContain('Pending');
  });

  it('never renders a raw snake_case status token', () => {
    const el = render(<OrderRow order={order({ status: 'out_for_delivery' })} />);
    const text = el.textContent ?? '';
    expect(text).toContain('Out for delivery');
    expect(text).not.toContain('out_for_delivery');
  });

  it('summarises extra lines from itemCount instead of listing them', () => {
    const el = render(<OrderRow order={order({ itemCount: 3 })} />);
    expect(el.textContent).toContain('Building Blocks Set for Kids + 2 more');
  });

  it('falls back to a line count when no preview came back', () => {
    const el = render(<OrderRow order={order({ items: [], itemCount: 2 })} />);
    expect(el.textContent).toContain('2 items');
  });

  it('clamps every variable-length string so one long name cannot widen the row', () => {
    const el = render(
      <OrderRow
        order={order({
          items: [
            {
              productName: 'A'.repeat(400),
              imageUrl: null,
              quantity: 1,
            },
          ],
        })}
      />,
    );
    // The order number and the product summary are the two strings a
    // customer's data controls; both must be `truncate`, and the row's text
    // column must be allowed to shrink below its min-content width.
    const truncated = el.querySelectorAll('.truncate');
    expect(truncated.length).toBeGreaterThanOrEqual(2);
    expect(el.querySelectorAll('.min-w-0').length).toBeGreaterThan(0);
  });

  it('is one link to the order, with no nested interactive element', () => {
    const el = render(<OrderRow order={order()} />);
    const links = el.querySelectorAll('a');
    expect(links.length).toBe(1);
    expect(links[0]?.getAttribute('href')).toBe('/account/orders/o1');
  });
});

describe('status tones', () => {
  it('maps every OrderStatus the backend can emit', () => {
    // Mirrors packages/types OrderStatus. A new state must be added to the
    // tone table deliberately, not silently drawn as grey.
    const statuses = [
      'pending',
      'confirmed',
      'processing',
      'packed',
      'ready_to_ship',
      'shipped',
      'out_for_delivery',
      'delivered',
      'completed',
      'cancelled',
      'refunded',
      'failed',
      'partially_returned',
      'partially_refunded',
    ];
    const unmapped = statuses.filter((s) => statusTone(s) === 'neutral');
    // `refunded` and the two `partially_*` states are intentionally neutral.
    expect(unmapped).toEqual(['refunded', 'partially_returned', 'partially_refunded']);
  });

  it('separates delivered from cancelled by more than colour', () => {
    const delivered = render(<StatusText status="delivered" />).textContent;
    expect(delivered).toBe('Delivered');
    act(() => root?.unmount());
    container?.remove();

    const cancelled = render(<StatusText status="cancelled" />).textContent;
    expect(cancelled).toBe('Cancelled');
  });

  it('tolerates a missing status without rendering "undefined"', () => {
    const el = render(<StatusPill status={null} />);
    expect(el.textContent).toBe('');
    expect(statusTone(undefined)).toBe('neutral');
  });
});
