/**
 * @vitest-environment jsdom
 *
 * The Orders screen against a mocked API: it must open on the fulfillment
 * queue, render only what the API classified, keep status/payment/shipment
 * apart, drive views and cards through the URL, and never hide a failure.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const { nav, replace } = vi.hoisted(() => {
  const nav = { search: '' };
  const replace = vi.fn((url: string) => {
    nav.search = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  });
  return { nav, replace };
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => '/orders',
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/permissions', () => ({ useAdminPermissions: () => ({ can: () => true, ready: true }) }));

const { ordersApi, shippingApi, warehouseApi } = vi.hoisted(() => ({
  ordersApi: { list: vi.fn(), overview: vi.fn(), export: vi.fn(), bulkStatus: vi.fn(), bulkCancel: vi.fn() },
  shippingApi: { createShipmentsBulk: vi.fn() },
  warehouseApi: { list: vi.fn(async () => ({ data: [] })) },
}));
vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/api');
  return { ...actual, ordersApi, shippingApi, warehouseApi };
});

import OrdersPage from './page';

const overview = {
  tabs: { queue: 2, all: 9, payment_issues: 4, cancelled: 3, to_process: 1, processing: 0, ready_to_ship: 1 },
  cards: {
    toProcess: { count: 1, value: '499' },
    processing: { count: 0 },
    readyToShip: { count: 1, value: '198' },
    inTransit: { count: 0, value: '0' },
    deliveredToday: { count: 0, previous: 0 },
    paymentIssues: { count: 4, value: '5000' },
    codToCollect: { count: 1, value: '198', deliveredUnrecordedCount: 0, deliveredUnrecordedValue: '0' },
    prepaidCollected: { today: '499', yesterday: '0' },
    placedToday: 1,
  },
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  dayStart: '2026-10-17T18:30:00.000Z',
  generatedAt: '2026-10-18T10:00:00.000Z',
};

const row = (over: Record<string, unknown>) => ({
  id: 'id-1',
  orderNumber: 'ORD-1',
  customerName: 'Shreeja Dash',
  customerEmail: '',
  customerPhone: '9170081133',
  status: 'confirmed',
  paymentStatus: 'captured',
  paymentMethod: 'online',
  paymentState: 'paid',
  paymentSettled: true,
  fulfillmentEligible: true,
  stage: 'to_process',
  nextAction: 'begin_processing',
  totalAmount: '499.00',
  itemCount: 1,
  unitCount: 2,
  channel: 'web',
  shipment: null,
  createdAt: '2026-10-18T05:00:00.000Z',
  ...over,
});

let root: Root;
let container: HTMLDivElement;

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <OrdersPage />
      </QueryClientProvider>,
    );
  });
  await flush();
  await flush();
}

const text = () => document.body.textContent ?? '';
const button = (name: RegExp) =>
  [...document.querySelectorAll('button')].find((b) => name.test(b.textContent ?? '') || name.test(b.getAttribute('aria-label') ?? ''));

beforeEach(() => {
  nav.search = '';
  replace.mockClear();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
  ordersApi.overview.mockResolvedValue({ data: overview });
  ordersApi.list.mockResolvedValue({
    data: {
      items: [
        row({}),
        row({ id: 'id-2', orderNumber: 'ORD-2', paymentMethod: 'cod', paymentState: 'cod_confirmed', status: 'ready_to_ship', nextAction: 'create_shipment', totalAmount: '198.00' }),
      ],
      pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
    },
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('Orders page', () => {
  it('opens on the fulfillment queue and asks the server for it', async () => {
    await mount();
    expect(ordersApi.list).toHaveBeenCalledWith(expect.objectContaining({ view: 'queue', page: 1, limit: 25 }));
    // Tab counts are computed for the filters, not for one view.
    expect(ordersApi.overview.mock.calls[0]![0]).not.toHaveProperty('view');
    const queueTab = [...document.querySelectorAll('[role="tab"]')].find((t) => /Fulfillment queue/.test(t.textContent ?? ''))!;
    expect(queueTab.getAttribute('aria-selected')).toBe('true');
    expect(queueTab.textContent).toContain('2');
    expect(text()).toContain('Unpaid, failed and cancelled orders never appear here');
  });

  it('shows order status, payment state and next action as separate facts from the API', async () => {
    await mount();
    expect(text()).toContain('PREPAID · PAID');
    expect(text()).toContain('COD · CONFIRMED');
    expect(text()).toContain('Expected to collect ₹198');
    expect(text()).toContain('Ready to ship');
    expect(text()).toContain('Create shipment');
    expect(text()).toContain('1 product · 2 units');
  });

  it('switches view through the URL', async () => {
    await mount();
    const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => /Payment issues/.test(t.textContent ?? '')) as HTMLButtonElement;
    await act(async () => tab.click());
    expect(replace).toHaveBeenLastCalledWith('/orders?view=payment_issues', { scroll: false });
  });

  it('opens the matching filtered list when a summary card is clicked', async () => {
    await mount();
    const card = [...document.querySelectorAll('section[aria-label="Order summary"] button')].find((b) =>
      /Ready to ship/i.test(b.textContent ?? ''),
    ) as HTMLButtonElement;
    await act(async () => card.click());
    expect(replace).toHaveBeenLastCalledWith('/orders?stage=ready_to_ship', { scroll: false });
  });

  it('keeps the list usable when the summary fails, and says so', async () => {
    ordersApi.overview.mockRejectedValue(new Error('boom'));
    await mount();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Order summary could not be loaded');
    expect(text()).toContain('ORD-1');
  });

  it('renders an explicit empty state for an empty queue', async () => {
    ordersApi.list.mockResolvedValue({ data: { items: [], pagination: { page: 1, limit: 25, total: 0, totalPages: 1 } } });
    await mount();
    expect(text()).toContain('Nothing to fulfil — no verified orders are waiting.');
  });

  it('renders an error state when the list fails', async () => {
    ordersApi.list.mockRejectedValue(new Error('Request failed'));
    await mount();
    expect(text()).toMatch(/try again|retry/i);
  });

  it('shows every per-order failure of a bulk action', async () => {
    ordersApi.bulkStatus.mockResolvedValue({
      data: {
        total: 1,
        succeeded: 0,
        failed: 1,
        results: [{ id: 'id-1', ok: false, error: 'This order was updated by someone else a moment ago.' }],
      },
    });
    await mount();
    const checkbox = container.querySelector('input[aria-label="Select ORD-1"]') as HTMLInputElement;
    await act(async () => checkbox.click());
    await flush();
    expect(text()).toContain('1 selected');
    await act(async () => button(/Mark processing \(1\)/)!.click());
    await flush();
    const confirm = [...document.querySelectorAll('[role="dialog"] button')].find((b) => /^Mark processing$/.test(b.textContent?.trim() ?? '')) as HTMLButtonElement;
    await act(async () => confirm.click());
    await flush();
    expect(ordersApi.bulkStatus).toHaveBeenCalledWith({ orderIds: ['id-1'], status: 'processing' });
    expect(text()).toContain('0 succeeded · 1 failed');
    expect(text()).toContain('This order was updated by someone else a moment ago.');
    expect(text()).toContain('ORD-1');
  });
});
