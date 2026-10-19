/**
 * @vitest-environment jsdom
 *
 * The redesigned order detail pieces: progress tracker, activity timeline,
 * section navigation, manage-order actions and the customer card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { OrderDetail } from '@/lib/api';
import { OrderProgressTracker } from './order-progress';
import { OrderTimelineCard } from './order-timeline-card';
import { OrderSectionNav } from './order-detail-header';
import { OrderActionsCard } from './order-actions-card';
import { OrderCustomerCard } from './order-customer-card';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

let root: Root;
let container: HTMLDivElement;

async function render(node: React.ReactNode) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(node));
}

const text = () => container.textContent ?? '';
const byText = (re: RegExp) => [...container.querySelectorAll('button')].find((b) => re.test(b.textContent ?? '')) as HTMLButtonElement;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const baseOrder = {
  id: 'o1',
  orderNumber: 'ORD-1',
  status: 'delivered',
  paymentMethod: 'cod',
  paymentStatus: 'pending',
  canCancel: false,
  customerName: 'Shreeja Dash',
  customerPhone: '+917008113370',
  customerEmail: 'a@b.co',
  shippingAddress: { fullName: 'shreeja dash', line1: 'Village Bhanapur', city: 'Puri', state: 'Odisha', postalCode: '752111', phone: '7008113370' },
  adminTransitions: [] as string[],
} as unknown as OrderDetail;

describe('OrderProgressTracker', () => {
  it('names the current stage and exposes it to assistive tech', async () => {
    await render(
      <OrderProgressTracker
        status="processing"
        createdAt="2026-10-18T10:00:00.000Z"
        history={[{ toStatus: 'confirmed', createdAt: '2026-10-18T10:01:00.000Z' }]}
      />,
    );
    expect(container.querySelector('nav[aria-label="Order progress"]')).not.toBeNull();
    expect(container.querySelector('[aria-current="step"]')?.textContent).toContain('Packed');
    expect(text()).toContain('Packing in progress');
    expect(text()).toContain('Placed');
    expect(text()).toContain('Delivered');
  });

  it('ends a cancelled order in a Cancelled stop instead of upcoming stages', async () => {
    await render(
      <OrderProgressTracker
        status="cancelled"
        createdAt="2026-10-18T10:00:00.000Z"
        history={[{ toStatus: 'cancelled', createdAt: '2026-10-18T11:00:00.000Z' }]}
      />,
    );
    expect(text()).toContain('Cancelled');
    expect(text()).not.toContain('Out for delivery');
  });
});

describe('OrderTimelineCard', () => {
  const event = (i: number) => ({
    id: `e${i}`,
    eventType: 'status_change',
    fromStatus: 'pending',
    toStatus: 'confirmed',
    actorType: 'system',
    notes: `Event number ${i}`,
    createdAt: `2026-10-18T10:${String(10 + i).padStart(2, '0')}:00.000Z`,
  });

  it('shows the latest six and reveals the rest on demand', async () => {
    const events = Array.from({ length: 9 }, (_, i) => event(i + 1));
    await render(<OrderTimelineCard events={events} />);
    expect(text()).toContain('Activity (9)');
    expect(text()).toContain('Event number 6');
    expect(text()).not.toContain('Event number 7');
    expect(text()).toContain('3 earlier events hidden');

    await act(async () => byText(/Show all 9/).click());
    expect(text()).toContain('Event number 9');
    expect(byText(/Show less/).getAttribute('aria-expanded')).toBe('true');
    expect(text()).not.toContain('earlier events hidden');
  });

  it('renders an empty state', async () => {
    await render(<OrderTimelineCard events={[]} />);
    expect(text()).toContain('No activity recorded yet.');
  });

  it('shows audit detail for a package correction and who did it', async () => {
    await render(
      <OrderTimelineCard
        events={[
          {
            id: 'p1', eventType: 'note', fromStatus: 'processing', toStatus: 'processing', actorType: 'admin', actorId: 'abcdef1234567890',
            notes: 'Package corrected', createdAt: '2026-10-18T12:00:00.000Z',
            metadata: {
              source: 'package_edit',
              previous: { weightGrams: 500, lengthCm: 25, widthCm: 15, heightCm: 8 },
              next: { weightGrams: 750, lengthCm: 30, widthCm: 20, heightCm: 10 },
              reason: 'Scale was off',
            },
          },
        ]}
      />,
    );
    expect(text()).toContain('Admin · abcdef12');
    expect(text()).toContain('0.500 kg, 25 × 15 × 8 cm');
    expect(text()).toContain('0.750 kg, 30 × 20 × 10 cm');
    expect(text()).toContain('Reason: Scale was off');
  });
});

describe('OrderSectionNav', () => {
  it('links to every section and scrolls to it on click', async () => {
    const target = document.createElement('div');
    target.id = 'payment';
    document.body.appendChild(target);
    await render(<OrderSectionNav />);
    const links = [...container.querySelectorAll('nav[aria-label="Order sections"] a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['#items', '#payment', '#package', '#fulfillment', '#timeline']);
    const payment = container.querySelector('a[href="#payment"]') as HTMLAnchorElement;
    await act(async () => payment.click());
    expect(target.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });
});

describe('OrderActionsCard', () => {
  const props = { blocked: false, pending: false, cancelling: false, onTransition: vi.fn(async () => undefined), onCancel: vi.fn(async () => undefined) };

  it('refuses a delivery override without a written reason', async () => {
    const order = { ...baseOrder, status: 'shipped', adminTransitions: ['delivered'] } as OrderDetail;
    await render(<OrderActionsCard order={order} {...props} />);
    await act(async () => byText(/delivered \(override\)/).click());
    expect(toast.error).toHaveBeenCalled();
    expect(props.onTransition).not.toHaveBeenCalled();
  });

  it('sends the override with its reason once given', async () => {
    const order = { ...baseOrder, status: 'shipped', adminTransitions: ['delivered'] } as OrderDetail;
    await render(<OrderActionsCard order={order} {...props} />);
    const input = container.querySelector('#order-notes') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Courier confirmed handover by phone');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => byText(/delivered \(override\)/).click());
    expect(props.onTransition).toHaveBeenCalledWith('delivered', 'Courier confirmed handover by phone');
  });

  it('explains why there is nothing to do when payment is unsettled', async () => {
    await render(<OrderActionsCard order={baseOrder} {...props} blocked />);
    expect(text()).toContain('until the payment is settled');
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('offers cancel only when the order can be cancelled', async () => {
    await render(<OrderActionsCard order={{ ...baseOrder, canCancel: true } as OrderDetail} {...props} />);
    await act(async () => byText(/Cancel order/).click());
    expect(props.onCancel).toHaveBeenCalledWith('Cancelled by admin');
  });
});

describe('OrderCustomerCard', () => {
  it('shows contact and delivery details compactly', async () => {
    await render(<OrderCustomerCard order={baseOrder} />);
    expect(text()).toContain('Customer & delivery');
    expect(text()).toContain('+917008113370');
    expect(text()).toContain('a@b.co');
    expect(text()).toContain('Village Bhanapur');
    expect(text()).toContain('Puri, Odisha, 752111');
    // The delivery phone differs from the account phone by formatting only; it is listed once more, labelled.
    expect(text()).toContain('Deliver to: 7008113370');
  });

  it('copies a phone number on click', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await render(<OrderCustomerCard order={baseOrder} />);
    await act(async () => (container.querySelector('button[title="Copy phone number"]') as HTMLButtonElement).click());
    expect(writeText).toHaveBeenCalledWith('+917008113370');
  });
});
