/**
 * @vitest-environment jsdom
 *
 * What a customer sees for a hand-booked (manual) shipment: the five-step
 * tracker, partner + copyable AWB, "Track on {partner}" only with a link, the
 * "couldn't deliver" card, and one merged timeline.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CustomerTracking } from '@repo/types';
import type { OrderDetail } from '@/lib/api-types';
import { OrderProgress } from './OrderProgress';
import { OrderShipmentCard } from './OrderShipmentCard';
import { OrderTimeline } from './OrderTimeline';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

async function mount(node: React.ReactNode) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(node));
}

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const tracking = (over: Partial<CustomerTracking> = {}): CustomerTracking => ({
  stepIndex: 2, step: 'shipped', exception: null, expectedDeliveryOn: '2026-12-02', actionNeeded: null, support: null, live: true, ...over,
});

const shipment = (over: Partial<NonNullable<OrderDetail['shipment']>> = {}): NonNullable<OrderDetail['shipment']> => ({
  awbCode: 'DL12345678', trackingNumber: 'DL12345678', courierName: 'Delhivery', trackingUrl: 'https://track.example/DL12345678', status: 'IN_TRANSIT',
  statusLabel: 'In transit', estimatedDelivery: '2026-12-02', expectedDeliveryOn: '2026-12-02', lastUpdatedAt: '2026-11-27T08:00:00Z',
  events: [
    { status: 'IN_TRANSIT', label: 'In transit', message: 'Your parcel is on its way.', location: 'Delhi hub', occurredAt: '2026-11-27T08:00:00Z' },
    { status: 'PICKED_UP', label: 'Picked up by courier', message: null, location: null, occurredAt: '2026-11-26T09:00:00Z' },
  ],
  ...over,
});

describe('OrderProgress', () => {
  it('highlights the current step and shows the arrival date, in text', async () => {
    await mount(<OrderProgress tracking={tracking()} />);
    const current = container.querySelector('[aria-current="step"]')!;
    expect(current.textContent).toContain('Shipped');
    expect(current.textContent).toContain('current step');
    expect(container.textContent).toContain('Arriving by Wed, 2 Dec');
    expect(container.querySelector('[aria-live="polite"]')!.textContent).toBe('Shipped, arriving by Wed, 2 Dec');
  });
  it('shows a failed delivery instead of an arrival date', async () => {
    await mount(<OrderProgress tracking={tracking({ stepIndex: 3, step: 'out_for_delivery', exception: 'delivery_failed' })} />);
    expect(container.textContent).toContain('Delivery attempt failed — the courier will try again');
    expect(container.textContent).not.toContain('Arriving by');
  });
});

describe('OrderShipmentCard with a manual shipment', () => {
  it('names the partner, offers a copyable AWB and "Track on Delhivery"', async () => {
    await mount(<OrderShipmentCard orderNumber="KJ-1" shipment={shipment()} tracking={tracking()} />);
    expect(container.textContent).toContain('DL12345678');
    expect(container.textContent).toContain('via Delhivery');
    const link = container.querySelector('a[href="https://track.example/DL12345678"]')!;
    expect(link.textContent).toContain('Track on Delhivery');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });
  it('shows no tracking link when there is none (never an invented one)', async () => {
    await mount(<OrderShipmentCard orderNumber="KJ-1" shipment={shipment({ trackingUrl: null })} tracking={tracking()} />);
    expect(container.querySelector('a[target="_blank"]')).toBeNull();
    expect(container.textContent).toContain('DL12345678');
  });
  it('offers call and WhatsApp when a delivery failed', async () => {
    await mount(
      <OrderShipmentCard
        orderNumber="KJ-1"
        shipment={shipment({ status: 'NDR', statusLabel: 'Delivery attempt failed — the courier will try again' })}
        tracking={tracking({ exception: 'delivery_failed', support: { phoneDisplay: '+91 99114 75599', phoneTel: '+919911475599', whatsapp: '+919911475599' } })}
      />,
    );
    const alert = container.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("Couldn't deliver");
    expect(alert.querySelector('a[href="tel:+919911475599"]')).not.toBeNull();
    expect(alert.querySelector('a[href^="https://wa.me/919911475599"]')).not.toBeNull();
  });
  it('keeps the legacy Shiprocket rendering when there is no unified shipment', async () => {
    await mount(<OrderShipmentCard orderNumber="KJ-1" shipment={{ awbCode: 'SR1', courierName: 'Xpress', trackingUrl: 'https://shiprocket.co/tracking/SR1', estimatedDelivery: null, status: 'in_transit' }} />);
    expect(container.textContent).toContain('In transit');
    expect(container.textContent).toContain('Track on courier site');
  });
});

describe('OrderTimeline', () => {
  it('merges courier events with the order history, newest first', async () => {
    await mount(
      <OrderTimeline
        events={[{ id: 'h1', fromStatus: null, toStatus: 'confirmed', notes: null, createdAt: '2026-11-25T05:00:00Z' }]}
        currentStatus="shipped"
        shipmentEvents={shipment().events}
      />,
    );
    const items = [...container.querySelectorAll('li')].map((li) => li.querySelector('p')!.textContent);
    expect(items).toEqual(['In transit', 'Picked up by courier', 'Order confirmed']);
    expect(container.textContent).toContain('Your parcel is on its way. · Location: Delhi hub');
  });
});
