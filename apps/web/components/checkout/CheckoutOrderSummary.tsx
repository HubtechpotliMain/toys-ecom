'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Cart, CheckoutValidation } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CheckoutSummaryPanel } from './CheckoutSummaryPanel';

interface CheckoutOrderSummaryProps {
  cart: Cart;
  validation: CheckoutValidation | null;
  loading?: boolean;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  isApplyingCoupon?: boolean;
  couponRequestError?: string | null;
  requiresAuth?: boolean;
  authLoading?: boolean;
}

/**
 * The order summary, in the two shapes it needs.
 *
 * On phones it is a collapsed row — the grand total, which is the only figure a
 * shopper mid-checkout actually needs, plus a tap to see the breakdown. A fully
 * expanded ledger sat between every step and the end of the page, so the step
 * the shopper was working on was never the last thing on screen.
 *
 * From `lg` up the disclosure is gone and the panel is simply open in the
 * sticky right column, where there is room for it.
 */
export function CheckoutOrderSummary({
  cart,
  validation,
  loading,
  onApplyCoupon,
  onRemoveCoupon,
  isApplyingCoupon,
  couponRequestError,
  requiresAuth: requiresAuthProp,
  authLoading: authLoadingProp,
}: CheckoutOrderSummaryProps) {
  const displayCart = validation?.cart ?? cart;
  const [open, setOpen] = useState(false);

  // The checkout page already resolves the session and shows "Signed in
  // securely"; the summary must never contradict it with its own auth guess.
  const requiresAuth = requiresAuthProp ?? false;
  const authLoading = authLoadingProp ?? false;

  if (loading && !displayCart?.items?.length) {
    return (
      <div
        className="-mx-4 space-y-3 border-y border-border/70 bg-surface-snow p-4 sm:mx-0 sm:rounded-friendly sm:border"
        aria-busy="true"
      >
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-5 w-1/3 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  const total = displayCart?.totals?.grandTotal ?? displayCart?.subtotal ?? '0';

  return (
    <section
      aria-label="Order summary"
      className="-mx-4 border-y border-border/70 bg-surface-snow sm:mx-0 sm:rounded-friendly sm:border"
    >
      {/* Phone: the header is the control. 56px, the total always legible. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="checkout-summary-body"
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500 lg:hidden"
      >
        <span className="flex items-center gap-1.5 text-[15px] font-semibold text-surface-ink">
          Order summary
          <ChevronDown
            className={cn(
              'h-4 w-4 text-surface-ink-muted transition-transform duration-200',
              open ? 'rotate-180' : null,
            )}
            aria-hidden
          />
        </span>
        <span className="text-[17px] font-bold tabular-nums text-surface-ink">
          {formatPrice(total)}
        </span>
      </button>

      {/* Desktop: a plain heading, because the panel below is always open. */}
      <h2 className="hidden px-4 pt-4 text-[17px] font-semibold tracking-[-0.01em] text-surface-ink lg:block">
        Order summary
      </h2>

      <div
        id="checkout-summary-body"
        className={cn(
          'px-4 pb-4 lg:block lg:border-t-0 lg:pt-3',
          open ? 'block border-t border-border/70 pt-4' : 'hidden',
        )}
      >
        <CheckoutSummaryPanel
          cart={displayCart}
          onApplyCoupon={onApplyCoupon}
          onRemoveCoupon={onRemoveCoupon}
          isApplyingCoupon={isApplyingCoupon}
          couponRequestError={couponRequestError}
          requiresAuth={requiresAuth}
          authLoading={authLoading}
        />
      </div>
    </section>
  );
}
