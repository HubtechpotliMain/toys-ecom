'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { Cart } from '@repo/types';
import { useAuth } from '@/hooks/use-auth';
import { Section } from '@/components/checkout/CheckoutUI';
import { CheckoutSummaryPanel } from '@/components/checkout/CheckoutSummaryPanel';
import { CartTrustStrip } from './CartTrustStrip';

/**
 * The cart page's order summary.
 *
 * It is now the *same* panel checkout renders, inside the same section band,
 * with a checkout button added. Previously this was a separate card component
 * with its own typography and its own free-shipping meter, so a shopper moving
 * from /cart to /checkout watched the totals they were reading change shape and
 * weight — the one place in the journey where that is least welcome.
 *
 * Every figure still comes from the API's cart totals. Nothing is computed here
 * and no cart behaviour lives in this file.
 */

interface CartSummaryProps {
  cart: Cart;
  showCheckout?: boolean;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  isApplyingCoupon?: boolean;
  couponRequestError?: string | null;
  /** Lets a caller pass its already-resolved session state to prevent auth drift. */
  requiresAuth?: boolean;
  authLoading?: boolean;
  /** Drops the trust strip, for places with no room for it. */
  compact?: boolean;
}

export function CartSummary({
  cart,
  showCheckout = true,
  onApplyCoupon,
  onRemoveCoupon,
  isApplyingCoupon,
  couponRequestError,
  requiresAuth: requiresAuthOverride,
  authLoading: authLoadingOverride,
  compact = false,
}: CartSummaryProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const requiresAuth = requiresAuthOverride ?? !isAuthenticated;
  const authLoading = authLoadingOverride ?? isLoading;

  return (
    <Section title="Order summary">
      <CheckoutSummaryPanel
        cart={cart}
        onApplyCoupon={onApplyCoupon}
        onRemoveCoupon={onRemoveCoupon}
        isApplyingCoupon={isApplyingCoupon}
        couponRequestError={couponRequestError}
        requiresAuth={requiresAuth}
        authLoading={authLoading}
      />

      {showCheckout && (
        <Button
          asChild
          className="mt-4 h-12 w-full bg-spark-500 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
        >
          <Link href="/checkout">
            Proceed to checkout
            <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden />
          </Link>
        </Button>
      )}

      {!compact && (
        <div className="mt-4 border-t border-border/70 pt-3">
          <CartTrustStrip compact />
        </div>
      )}
    </Section>
  );
}
