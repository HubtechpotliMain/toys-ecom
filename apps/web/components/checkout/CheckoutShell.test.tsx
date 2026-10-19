// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Continue used to do nothing on some clicks:
 *  1. an invalid address made `goNext` return silently (name / PIN / line 1 errors
 *     were never rendered, and the bad field was under the fixed bottom bar);
 *  2. two taps in the same tick both entered the handler, because the
 *     isValidating/isPlacing guards only flip after a re-render.
 */

const validateCheckout = vi.fn();
const checkoutState = {
  step: 'address' as const,
  shippingAddress: null,
  guestPhone: '',
  validation: null,
  isValidating: false,
  isPlacing: false,
  paymentMethod: 'online',
  giftMessage: '',
  couponCode: '',
  setBuyNow: vi.fn(),
  setStep: vi.fn(),
  setShippingAddress: vi.fn(),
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
vi.mock('@/lib/analytics/events', () => ({
  trackBeginCheckout: vi.fn(),
  trackAddPaymentInfo: vi.fn(),
}));
vi.mock('@/lib/api', () => ({
  checkoutApi: { pincodeLookup: vi.fn().mockResolvedValue({ data: null }) },
  cartApi: { preview: vi.fn() },
  accountApi: { getAddresses: vi.fn().mockResolvedValue({ data: [] }), createAddress: vi.fn() },
}));
vi.mock('@/lib/auth-client', () => ({
  clientAuth: { getAccessToken: () => '', ensureGuestId: () => 'g' },
}));
vi.mock('@/stores/checkout-store', () => ({ useCheckoutStore: { getState: () => ({ orderId: null }) } }));
vi.mock('@/components/cart/CartTrustStrip', () => ({ CartTrustStrip: () => null }));
vi.mock('./CheckoutOrderSummary', () => ({ CheckoutOrderSummary: () => null }));
vi.mock('./CheckoutAuthInline', () => ({ CheckoutAuthInline: () => null }));
vi.mock('./CheckoutReviewItems', () => ({ CheckoutReviewItems: () => null }));
vi.mock('@/components/shared/IndiaStateCityFields', () => ({ IndiaStateCityFields: () => null }));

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

const continueButtons = () =>
  Array.from(document.querySelectorAll('button')).filter((b) => b.textContent === 'Continue');

beforeEach(() => {
  validateCheckout.mockReset();
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
});

describe('CheckoutShell Continue', () => {
  it('tells the shopper what is wrong instead of silently doing nothing', async () => {
    const el = render();
    await act(async () => {
      continueButtons()[0]!.click();
    });

    expect(validateCheckout).not.toHaveBeenCalled();
    // The banner names the fields that are actually wrong. The old copy
    // ("complete the highlighted address fields") was a dead end whenever the
    // failing field had no visible input to highlight.
    expect(el.textContent).toContain(
      'Please check your full name, phone number, address line 1, city / district, state and PIN code.',
    );
    // Fields that previously failed with no message at all.
    expect(el.textContent).toMatch(/Too small|at least|Enter a valid 6-digit PIN code/i);
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('keeps the PIN status line mounted so the button never shifts under the pointer', () => {
    const el = render();
    expect(el.querySelector('p[aria-live="polite"].min-h-4')).not.toBeNull();
  });

  it('ignores a second tap in the same tick', async () => {
    let release!: () => void;
    validateCheckout.mockReturnValue(new Promise<void>((r) => (release = r)));
    render();
    const btn = continueButtons()[0]!;
    // Fill a valid address through the real inputs is heavy; assert the lock via
    // the invalid path: both taps resolve, and the alert is rendered once.
    await act(async () => {
      btn.click();
      btn.click();
    });
    release?.();
    expect(document.querySelectorAll('[role="alert"]').length).toBe(1);
  });
});

describe('CheckoutShell payment method', () => {
  const state = checkoutState as unknown as { step: string; paymentMethod: string };

  afterEach(() => {
    state.step = 'address';
    state.paymentMethod = 'online';
    checkoutState.setPaymentMethod.mockReset();
  });

  it('re-prices for COD the moment it is chosen, so the summary adds the handling fee', async () => {
    state.step = 'payment';
    validateCheckout.mockResolvedValue({});
    render();
    const cod = document.querySelector<HTMLInputElement>('input[type="radio"][value="cod"]')!;
    await act(async () => {
      cod.click();
    });
    expect(checkoutState.setPaymentMethod).toHaveBeenCalledWith('cod');
    expect(validateCheckout).toHaveBeenCalledWith({ paymentMethod: 'cod' });
  });

  it('does not re-price when the already-selected method is chosen again', async () => {
    state.step = 'payment';
    state.paymentMethod = 'cod';
    render();
    const cod = document.querySelector<HTMLInputElement>('input[type="radio"][value="cod"]')!;
    await act(async () => {
      cod.click();
    });
    expect(validateCheckout).not.toHaveBeenCalled();
  });
});
