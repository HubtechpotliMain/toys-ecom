/**
 * @vitest-environment jsdom
 *
 * The Shipping card: hidden while the flag is off, "Pack & book" only when the
 * order is eligible, one primary next action, the exact server message on a
 * refusal, and every update sent with an Idempotency-Key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ManualShipment, ManualShippingView } from '@/lib/api/manual-shipping';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  record: vi.fn(),
  book: vi.fn(),
  cancel: vi.fn(),
  undo: vi.fn(),
  correct: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/api/manual-shipping', async () => ({
  ...(await vi.importActual<object>('@/lib/api/manual-shipping')),
  manualShippingApi: api,
}));

import { ManualShippingCard } from './manual-shipping-card';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;

let root: Root;
let container: HTMLDivElement;

const copy = { customerName: 'Asha Rao', phone: '9876543210', address: '12 MG Road, Pune', pincode: '411001', city: 'Pune', state: 'MH', orderNumber: 'KJ-1', declaredValue: 999, cod: { amount: 999 } };
const partners = [{ key: 'delhivery', displayName: 'Delhivery', panelUrl: 'https://panel.example/', trackingUrlTemplate: null, awbHint: null, active: true }];
const shipment = (over: Partial<ManualShipment> = {}): ManualShipment => ({
  id: 's1', status: 'BOOKED', statusLabel: 'Booked', live: true, allowedNext: ['PICKED_UP', 'CANCELLED'], primaryNext: 'PICKED_UP', secondaryNext: ['CANCELLED'],
  partner: { key: 'delhivery', displayName: 'Delhivery', panelUrl: null }, awb: 'AWB12345', trackingUrl: 'https://t.example/AWB12345', bookedAt: '2026-11-27T04:00:00Z',
  bookedBy: 'a1', expectedPickupOn: null, expectedDeliveryOn: null, partnerReference: null, internalNote: null, costPaid: null, paymentMode: 'PREPAID', codAmount: 0,
  cancelReason: null, lastEventAt: null, documents: [], undoableEventId: null, correctableEventId: null, canEditBooking: true,
  events: [{ id: 'e1', status: 'BOOKED', label: 'Booked', occurredAt: '2026-11-27T04:00:00Z', recordedAt: '2026-11-27T04:01:00Z', location: null, customerMessage: null, internalNote: null, ndrReason: null, notified: false, recordedBy: { id: 'a1', name: 'Ravi K' }, voided: false, correction: null }],
  ...over,
});
const view = (over: Partial<Extract<ManualShippingView, { enabled: true }>> = {}): ManualShippingView => ({
  enabled: true, eligibility: { ok: true }, otherProviderLive: null, hold: null, partners, copy, shipment: null, ...over,
});

async function flush() {
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

async function mount(orderStatus = 'packed') {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={qc}>
        <ManualShippingCard orderId="o1" orderStatus={orderStatus} items={[{ id: 'i1', productName: 'RC Car', quantity: 1 }]} packageText="0.80 kg · 30×20×10 cm" />
      </QueryClientProvider>,
    ),
  );
  await flush();
}

const button = (re: RegExp) => [...document.querySelectorAll('button')].find((b) => re.test(b.textContent ?? '')) as HTMLButtonElement | undefined;

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  for (const f of Object.values(toast)) f.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.replaceChildren();
});

describe('ManualShippingCard', () => {
  it('renders nothing while manual shipping is switched off', async () => {
    api.get.mockResolvedValue({ enabled: false });
    await mount();
    expect(container.textContent).toBe('');
  });

  it('offers Pack & book only when the order is eligible, and says why not', async () => {
    api.get.mockResolvedValue(view({ eligibility: { ok: false, code: 'PAYMENT_PENDING', message: 'The customer has not completed the prepaid payment.' } }));
    await mount();
    expect(container.textContent).toContain('The customer has not completed the prepaid payment.');
    expect(button(/Pack & book/)!.disabled).toBe(true);
  });

  it('opens the wizard with the copy panel and a COD banner', async () => {
    api.get.mockResolvedValue(view());
    await mount();
    await act(async () => button(/Pack & book/)!.click());
    await flush();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Copy for partner panel');
    expect(dialog.textContent).toContain('enter COD amount ₹999 on the partner panel');
    expect(dialog.textContent).toContain('Open Delhivery');
    expect((dialog.querySelector('input[autocomplete="off"]') as HTMLInputElement | null)?.className).toContain('font-mono');
  });

  it('shows one primary next action and records it with an Idempotency-Key', async () => {
    api.get.mockResolvedValue(view({ shipment: shipment() }));
    api.record.mockResolvedValue({ manualShipment: view({ shipment: shipment({ status: 'PICKED_UP', statusLabel: 'Picked up', primaryNext: 'IN_TRANSIT', secondaryNext: [] }) }), replayed: false, warnings: [], status: 'shipped' });
    await mount();
    expect(container.textContent).toContain('AWB12345');
    await act(async () => button(/Mark picked up/)!.click());
    await flush();
    const save = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Mark picked up') as HTMLButtonElement;
    await act(async () => save.click());
    await flush();
    expect(api.record).toHaveBeenCalledTimes(1);
    const [orderId, body, key] = api.record.mock.calls[0]!;
    expect(orderId).toBe('o1');
    expect(body).toMatchObject({ expectedShipmentStatus: 'BOOKED', status: 'PICKED_UP', notifyCustomer: true });
    expect(String(key).length).toBeGreaterThanOrEqual(8);
    expect(toast.success).toHaveBeenCalled();
  });

  it('shows the exact server message when an update is refused and rolls back', async () => {
    api.get.mockResolvedValue(view({ shipment: shipment() }));
    api.record.mockRejectedValue(Object.assign(new Error('This order was updated by someone else a moment ago. Refresh and try again.'), { status: 409 }));
    await mount();
    await act(async () => button(/Mark picked up/)!.click());
    await flush();
    const save = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Mark picked up') as HTMLButtonElement;
    await act(async () => save.click());
    await flush();
    expect(toast.error.mock.calls[0]?.[0]).toContain('This order was updated by someone else a moment ago.');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('This order was updated by someone else');
  });

  it('marks a failed delivery as an exception and offers Undo to its recorder', async () => {
    api.get.mockResolvedValue(view({ shipment: shipment({ status: 'NDR', statusLabel: 'Delivery failed', primaryNext: 'OUT_FOR_DELIVERY', secondaryNext: ['IN_TRANSIT', 'DELIVERED', 'RTO_INITIATED'], undoableEventId: 'e9' }) }));
    await mount();
    expect(container.textContent).toContain('Delivery failed');
    expect(button(/Mark out for delivery/)).toBeTruthy();
    expect(button(/Undo last update/)).toBeTruthy();
  });
});
