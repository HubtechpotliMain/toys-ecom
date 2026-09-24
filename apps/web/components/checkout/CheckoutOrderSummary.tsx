'use client';

import { CartSummary } from '@/components/cart/CartSummary';
import { FreeShippingBar } from '@/components/cart/FreeShippingBar';
import type { Cart, CheckoutValidation } from '@repo/types';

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

export function CheckoutOrderSummary({
  cart, validation, loading, onApplyCoupon, onRemoveCoupon, isApplyingCoupon, couponRequestError, requiresAuth: requiresAuthProp, authLoading: authLoadingProp,
}: CheckoutOrderSummaryProps) {
  const displayCart = validation?.cart ?? cart;

  // The checkout page already shows "Signed in securely" when authenticated
  // (confirmed by middleware cookie checks). We must not show a conflicting
  // "Sign in to use coupon codes" message in the order summary. Use the
  // checkout page's own auth resolution: only show the auth gate while the
  // page is still loading, never simply because useAuth happens to disagree.
  const requiresAuth = requiresAuthProp ?? false;
  const authLoading = authLoadingProp ?? false;

  if (loading && !displayCart?.items?.length) {
    return (
      <div className="space-y-4 rounded-friendly border border-border/60 bg-surface-snow p-4 shadow-soft" aria-busy="true">
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-16 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FreeShippingBar subtotal={displayCart.subtotal} totals={displayCart.totals} />
      <CartSummary
        cart={displayCart}
        showCheckout={false}
        compact
        onApplyCoupon={onApplyCoupon}
        onRemoveCoupon={onRemoveCoupon}
        isApplyingCoupon={isApplyingCoupon}
        couponRequestError={couponRequestError}
        requiresAuth={requiresAuth}
        authLoading={authLoading}
      />
    </div>
  );
}
