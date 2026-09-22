'use client';

import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { formatPrice, parseMoney } from '@/lib/format';
import type { Cart } from '@repo/types';
import { CartCouponField } from './CartCouponField';
import { AvailableCoupons } from './AvailableCoupons';
import { FreeShippingBar } from './FreeShippingBar';
import { CartTrustStrip } from './CartTrustStrip';
import { useAuth } from '@/hooks/use-auth';

interface CartSummaryProps {
  cart: Cart;
  showCheckout?: boolean;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  isApplyingCoupon?: boolean;
  couponRequestError?: string | null;
  /** Lets checkout pass its already-resolved session state to prevent auth-gate drift. */
  requiresAuth?: boolean;
  authLoading?: boolean;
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
  const totals = cart.totals;
  const savings = totals?.savings ?? null;

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Order Summary</h2>

        {!compact && (
          <FreeShippingBar subtotal={cart.subtotal} totals={totals} />
        )}

        {onApplyCoupon && onRemoveCoupon && (
          <div className="space-y-4">
            <CartCouponField
              appliedCoupon={cart.appliedCoupon}
              onApply={onApplyCoupon}
              onRemove={onRemoveCoupon}
              isApplying={isApplyingCoupon}
              requiresAuth={requiresAuth}
              authLoading={authLoading}
              serverMessage={cart.totals?.couponError ?? null}
              requestError={couponRequestError}
            />
            {!cart.appliedCoupon && (
              <AvailableCoupons
                onApply={onApplyCoupon}
                isApplying={isApplyingCoupon}
                subtotal={cart.subtotal}
              />
            )}
          </div>
        )}

        <div className="space-y-2 text-sm" aria-live="polite" aria-atomic="true">
          {totals ? (
            <>
              <Row label="MRP" value={formatPrice(totals.mrp)} />
              {parseMoney(totals.productDiscount) > 0 && (
                <Row label="Product discount" value={`-${formatPrice(totals.productDiscount)}`} className="text-joy-700" />
              )}
              {parseMoney(totals.couponDiscount) > 0 && (
                <Row label="Coupon" value={`-${formatPrice(totals.couponDiscount)}`} className="text-joy-700" />
              )}
              <Row label="Shipping" value={parseMoney(totals.shipping) === 0 ? 'FREE' : formatPrice(totals.shipping)} />
              {parseMoney(totals.giftWrap) > 0 && <Row label="Gift wrap" value={formatPrice(totals.giftWrap)} />}
              <div className="border-t pt-2">
                <Row label="Total" value={formatPrice(totals.grandTotal)} bold />
              </div>
              {/* GST is already inside every listed price (see ProductPricing's
                  "Inclusive of GST" label) — shown here as an informational
                  note, not as another line the customer might read as being
                  added on top of Total. */}
              {parseMoney(totals.tax) > 0 && (
                <p className="text-xs text-muted-foreground">
                  Inclusive of all taxes (GST {formatPrice(totals.tax)})
                </p>
              )}
              {savings && parseMoney(savings) > 0 && (
                <p className="text-center text-sm font-medium text-joy-700">
                  You save {formatPrice(savings)} on this order
                </p>
              )}
            </>
          ) : (
            <Row label={`Subtotal (${cart.itemCount} items)`} value={formatPrice(cart.subtotal)} />
          )}
        </div>

        {!compact && <CartTrustStrip />}

        {showCheckout && (
          <Button asChild size="lg" className="w-full bg-spark-500 hover:bg-spark-600">
            <Link href="/checkout">Proceed to Checkout</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value, bold, className }: { label: string; value: string; bold?: boolean; className?: string }) {
  return (
    <div className={`flex justify-between gap-4 ${bold ? 'text-base font-semibold' : ''}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className={className ?? (bold ? '' : 'font-medium')}>{value}</span>
    </div>
  );
}
