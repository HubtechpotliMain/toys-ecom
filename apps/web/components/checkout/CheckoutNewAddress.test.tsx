// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Entering a NEW address at checkout used to fail with "Please complete the
 * highlighted address fields." while every visible field was filled in
 * correctly.
 *
 * The form was seeded from `checkout.shippingAddress`, which holds a raw
 * `addresses` row once a saved address has been selected (or rehydrated from
 * persisted checkout state). That row carries `email: null`, `line2: null`
 * and `landmark: null` — fields the form never renders — and `.optional()`
 * rejects null. So the resolver failed on three invisible fields, no field
 * error could be shown, and Continue silently refused forever.
 */

const validateCheckout = vi.fn().mockResolvedValue(undefined);
const setShippingAddress = vi.fn();
const checkoutState = {
  step: 'address' as const,
  // A previously selected saved address, exactly as the API returns it.
  shippingAddress: {
    id: '11111111-1111-4111-8111-111111111111',
    userId: 'aaaaaaaa-1111-4111-8111-111111111111',
    fullName: 'Old Name',
    phone: '9999999999',
    email: null,
    line1: 'Old line one here',
    line2: null,
    landmark: null,
    city: 'Indore',
    state: 'Madhya Pradesh',
    postalCode: '452001',
    country: 'IN',
    type: 'home',
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
  } as unknown,
  guestPhone: '',
  validation: null,
  isValidating: false,
  isPlacing: false,
  paymentMethod: 'online',
  giftMessage: '',
  couponCode: '',
  setBuyNow: vi.fn(),
  setStep: vi.fn(),
  setShippingAddress,
  setPincode: vi.fn(),
  setGuestPhone: vi.fn(),
  setCouponCode: vi.fn(),
  setValidation: vi.fn(),
  setPaymentMethod: vi.fn(),
  setGiftOptions: vi.fn(),
  rotateAttempt: vi.fn(),
  validateCheckout,
  completeCheckout: vi.fn(),
  verifyPayment: vi.fn(),
};

const createAddress = vi.fn().mockResolvedValue({});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/link', () => ({ default: (p: { children: React.ReactNode }) => <a>{p.children}</a> }));
vi.mock('@/hooks/use-cart', () => ({
  useCart: () => ({
    cart: { items: [{ id: '1' }], totals: {}, subtotal: '248' },
    applyCoupon: vi.fn(),
    removeCoupon: vi.fn(),
    isApplyingCoupon: false,
    couponRequestError: null,
  }),
}));
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock('@/hooks/use-checkout', () => ({ useCheckout: () => checkoutState }));
vi.mock('@/lib/meta-pixel', () => ({
  cartSnapshot: () => ({}),
  fbqInitiateCheckout: vi.fn(),
  rememberPendingOrder: vi.fn(),
}));
vi.mock('@/lib/api', () => ({
  checkoutApi: { pincodeLookup: vi.fn().mockResolvedValue({ data: null }) },
  cartApi: { preview: vi.fn() },
  accountApi: {
    getAddresses: vi.fn().mockResolvedValue({
      data: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          userId: 'aaaaaaaa-1111-4111-8111-111111111111',
          fullName: 'Old Name',
          phone: '9999999999',
          email: null,
          line1: 'Old line one here',
          line2: null,
          landmark: null,
          city: 'Indore',
          state: 'Madhya Pradesh',
          postalCode: '452001',
          country: 'IN',
          type: 'home',
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          deletedAt: null,
        },
      ],
    }),
    createAddress: (...args: unknown[]) => createAddress(...args),
  },
}));
vi.mock('@/lib/auth-client', () => ({
  clientAuth: { getAccessToken: () => '', ensureGuestId: () => 'g' },
}));
vi.mock('@/stores/checkout-store', () => ({ useCheckoutStore: { getState: () => ({ orderId: null }) } }));
vi.mock('@/components/cart/CartTrustStrip', () => ({ CartTrustStrip: () => null }));
vi.mock('./CheckoutOrderSummary', () => ({ CheckoutOrderSummary: () => null }));
vi.mock('./CheckoutAuthInline', () => ({ CheckoutAuthInline: () => null }));
vi.mock('./CheckoutReviewItems', () => ({ CheckoutReviewItems: () => null }));
// The real cascading dropdowns are Radix Selects, which need a pointer-capable
// environment. They drive the form exactly the way this stub does: setValue on
// an unregistered field, never a native <input> event.
vi.mock('@/components/shared/IndiaStateCityFields', () => ({
  IndiaStateCityFields: (p: {
    state: string;
    city: string;
    onStateChange: (v: string) => void;
    onCityChange: (v: string) => void;
  }) => (
    <>
      <input data-field="state" value={p.state} onChange={(e) => p.onStateChange(e.target.value)} />
      <input data-field="city" value={p.city} onChange={(e) => p.onCityChange(e.target.value)} />
    </>
  ),
}));

import { CheckoutShell } from './CheckoutShell';

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <QueryClientProvider client={new QueryClient()}>
        <CheckoutShell />
      </QueryClientProvider>,
    );
  });
  return container;
}

function setNative(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

const buttonWith = (text: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(text));

const continueButton = () =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Continue')!;

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
}

function fillNewAddress(el: HTMLElement) {
  const inputs = Array.from(el.querySelectorAll('input')) as HTMLInputElement[];
  const byName = (n: string) => inputs.find((i) => i.name === n)!;
  setNative(byName('shippingAddress.fullName'), 'Ravindra jha');
  setNative(byName('shippingAddress.phone'), '8823096882');
  setNative(byName('shippingAddress.postalCode'), '477445');
  setNative(byName('shippingAddress.line1'), 'B1 192 C old Railway Line');
  setNative(el.querySelector('[data-field="state"]') as HTMLInputElement, 'Madhya Pradesh');
  setNative(el.querySelector('[data-field="city"]') as HTMLInputElement, 'Bhind');
}

beforeEach(() => {
  validateCheckout.mockClear();
  setShippingAddress.mockClear();
  createAddress.mockClear();
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
});

describe('checkout: entering a new address', () => {
  it('accepts a valid new address even after a saved one was selected', async () => {
    const el = render();
    await settle();

    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => fillNewAddress(el));
    await act(async () => continueButton().click());
    await settle();

    expect(el.textContent).not.toContain('Please check your');
    expect(validateCheckout).toHaveBeenCalledTimes(1);
  });

  it('sends the canonical address, without the saved address id or DB-only fields', async () => {
    const el = render();
    await settle();
    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => fillNewAddress(el));
    await act(async () => continueButton().click());
    await settle();

    const sent = setShippingAddress.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(sent.id).toBeUndefined();
    expect(sent.userId).toBeUndefined();
    expect(sent.createdAt).toBeUndefined();
    expect(sent).toMatchObject({
      fullName: 'Ravindra jha',
      phone: '8823096882',
      line1: 'B1 192 C old Railway Line',
      city: 'Bhind',
      state: 'Madhya Pradesh',
      postalCode: '477445',
      country: 'IN',
    });
  });

  it('starts the new-address form blank instead of inheriting the saved one', async () => {
    const el = render();
    await settle();
    await act(async () => buttonWith('Add a new address')!.click());

    const inputs = Array.from(el.querySelectorAll('input')) as HTMLInputElement[];
    expect(inputs.find((i) => i.name === 'shippingAddress.fullName')!.value).toBe('');
    expect(inputs.find((i) => i.name === 'shippingAddress.line1')!.value).toBe('');
  });

  it('survives saved → new → saved → new without stale state', async () => {
    const el = render();
    await settle();

    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => buttonWith('Use a saved address')!.click());
    // Back on a saved address: Continue must not re-validate the blank form.
    await act(async () => continueButton().click());
    await settle();
    expect(el.textContent).not.toContain('Please check your');
    expect(validateCheckout).toHaveBeenCalledTimes(1);

    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => fillNewAddress(el));
    await act(async () => continueButton().click());
    await settle();
    expect(el.textContent).not.toContain('Please check your');
    expect(validateCheckout).toHaveBeenCalledTimes(2);
  });

  it('names the field that is actually invalid', async () => {
    const el = render();
    await settle();
    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => {
      fillNewAddress(el);
      const pin = (Array.from(el.querySelectorAll('input')) as HTMLInputElement[]).find(
        (i) => i.name === 'shippingAddress.postalCode',
      )!;
      setNative(pin, '4774');
    });
    await act(async () => continueButton().click());
    await settle();

    expect(el.textContent).toContain('Please enter a valid PIN code.');
    expect(validateCheckout).not.toHaveBeenCalled();
  });

  it('still offers to save the new address to the account', async () => {
    const el = render();
    await settle();
    await act(async () => buttonWith('Add a new address')!.click());
    await act(async () => fillNewAddress(el));
    await act(async () => continueButton().click());
    await settle();

    expect(createAddress).toHaveBeenCalledTimes(1);
    expect(createAddress.mock.calls[0]![0]).toMatchObject({ city: 'Bhind', postalCode: '477445' });
  });
});
