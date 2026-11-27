/**
 * @vitest-environment jsdom
 *
 * /track-order (guest) with a manual shipment: the same tracker, partner and
 * AWB as the account page, and no address or other PII in the payload it draws.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('next/image', () => ({ default: (p: { alt: string }) => <span data-img={p.alt} /> }));
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ isAuthenticated: false, token: null }) }));

import { GuestTrackingResult } from './TrackOrderClient';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('GuestTrackingResult', () => {
  it('shows the tracker, partner, AWB, updates and "Track on {partner}"', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <GuestTrackingResult
          result={{
            orderNumber: 'KJ-10042',
            status: 'out_for_delivery',
            createdAt: '2026-11-25T05:00:00Z',
            items: [{ productName: 'RC Car', imageUrl: null, productSlug: null, quantity: 1 }],
            shipment: {
              awbCode: 'DT998877', trackingNumber: 'DT998877', courierName: 'DTDC', status: 'OUT_FOR_DELIVERY', statusLabel: 'Out for delivery today',
              trackingUrl: 'https://track.example/DT998877', lastUpdatedAt: '2026-11-27T04:00:00Z', expectedDeliveryOn: '2026-11-27', estimatedDelivery: '2026-11-27',
              events: [{ status: 'OUT_FOR_DELIVERY', label: 'Out for delivery today', message: 'Your parcel is out for delivery today.', location: null, occurredAt: '2026-11-27T04:00:00Z' }],
            },
            tracking: { stepIndex: 3, step: 'out_for_delivery', exception: null, expectedDeliveryOn: '2026-11-27', actionNeeded: null, support: null, live: true },
          }}
        />,
      ),
    );
    expect(container.querySelector('[aria-current="step"]')!.textContent).toContain('Out for delivery');
    expect(container.textContent).toContain('DT998877');
    expect(container.textContent).toContain('Courier: DTDC');
    expect(container.textContent).toContain('Out for delivery today');
    expect(container.textContent).toContain('Your parcel is out for delivery today.');
    expect(container.querySelector('a[href="https://track.example/DT998877"]')!.textContent).toContain('Track on DTDC');
  });
});
