'use client';

import { ChevronDown, Tag, Truck, X } from 'lucide-react';
import type { Cart } from '@repo/types';
import { formatPrice, parseMoney } from '@/lib/format';
import { CartCouponField } from '@/components/cart/CartCouponField';
import { AvailableCoupons } from '@/components/cart/AvailableCoupons';
import { MoneyRow } from './CheckoutUI';

/**
 * The checkout order summary.
 *
 * Deliberately NOT `CartSummary`. That component is the cart page's summary and
 * still is; reusing it here is what dragged the cart's own card, its trust strip
 * and its free-shipping meter into checkout as a third nested surface. This is a
 * financial statement and nothing else: labels left, figures right, one rule
 * above the total.
 *
 * Every number is rendered exactly as the API supplied it. No figure on this
 * screen is computed here.
 */

interface CheckoutSummaryPanelProps {
  cart: Cart;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  isApplyingCoupon?: boolean;
  couponRequestError?: string | null;
  requiresAuth?: boolean;
  authLoading?: boolean;
}

export function CheckoutSummaryPanel({
  cart,
  onApplyCoupon,
  onRemoveCoupon,
  isApplyingCoupon,
  couponRequestError,
  requiresAuth = false,
  authLoading = false,
}: CheckoutSummaryPanelProps) {
  const totals = cart.totals;
  const savings = totals?.savings ?? null;
  const applied = cart.appliedCoupon;
  // A rejected code must never sit behind a closed disclosure — the shopper
  // would be left believing the discount applied. `undefined` rather than
  // `false` so a disclosure the shopper opened themselves is left alone.
  const couponProblem = Boolean(couponRequestError || totals?.couponError) || undefined;

  return (
    <div className="space-y-4">
      <FreeShippingNote cart={cart} />

      {onApplyCoupon && onRemoveCoupon ? (
        applied ? (
          /* Applied coupon: a single confirmed line, not a panel. The amount is
             already in the breakdown below, so this only has to say which code
             is live and how to drop it. */
          <div className="flex items-center gap-2 rounded-button bg-forest-500/10 px-3 py-2">
            <span className="text-[13px] font-semibold text-forest-600">
              {applied.code} applied
            </span>
            <button
              type="button"
              onClick={onRemoveCoupon}
              disabled={isApplyingCoupon}
              aria-label={`Remove coupon ${applied.code}`}
              className="-my-2 ml-auto inline-flex h-11 w-11 items-center justify-center rounded-button text-surface-ink-muted transition-colors hover:text-surface-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : (
          /* Collapsed by default. Most shoppers arrive without a code, and the
             offers list renders a card per coupon — unfolded, that was the
             single biggest block of visual noise on the page, above a total the
             shopper was trying to read. Nothing is removed, only deferred to
             the shopper who actually wants it. */
          <details className="group" open={couponProblem}>
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-[14px] font-semibold text-joy-700 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500">
              <Tag className="h-4 w-4 shrink-0" aria-hidden />
              Have a coupon code?
              <ChevronDown
                className="h-4 w-4 shrink-0 transition-transform duration-200 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-3 pt-2">
              <CartCouponField
                appliedCoupon={null}
                onApply={onApplyCoupon}
                onRemove={onRemoveCoupon}
                isApplying={isApplyingCoupon}
                requiresAuth={requiresAuth}
                authLoading={authLoading}
                serverMessage={totals?.couponError ?? null}
                requestError={couponRequestError}
              />
              <AvailableCoupons
                onApply={onApplyCoupon}
                isApplying={isApplyingCoupon}
                subtotal={cart.subtotal}
              />
            </div>
          </details>
        )
      ) : null}

      <div className="space-y-2" aria-live="polite" aria-atomic="true">
        {totals ? (
          <>
            <MoneyRow label="MRP" value={formatPrice(totals.mrp)} />
            {parseMoney(totals.productDiscount) > 0 && (
              <MoneyRow
                label="Product discount"
                value={`-${formatPrice(totals.productDiscount)}`}
                tone="credit"
              />
            )}
            {parseMoney(totals.couponDiscount) > 0 && (
              <MoneyRow
                label={applied ? `Coupon (${applied.code})` : 'Coupon'}
                value={`-${formatPrice(totals.couponDiscount)}`}
                tone="credit"
              />
            )}
            <MoneyRow
              label="Delivery"
              value={parseMoney(totals.shipping) === 0 ? 'FREE' : formatPrice(totals.shipping)}
              tone={parseMoney(totals.shipping) === 0 ? 'credit' : undefined}
            />
            {parseMoney(totals.giftWrap) > 0 && (
              <MoneyRow label="Gift wrap" value={formatPrice(totals.giftWrap)} />
            )}
            {parseMoney(totals.codFee ?? '0') > 0 && (
              <MoneyRow label="Payment handling fee" value={formatPrice(totals.codFee!)} />
            )}

            <div className="border-t border-border/70">
              <MoneyRow label="Total" value={formatPrice(totals.grandTotal)} total />
            </div>

            {/* GST is already inside every listed price — an informational note,
                never a line the customer could read as added on top of Total. */}
            {parseMoney(totals.tax) > 0 && (
              <p className="text-[12px] text-surface-ink-muted">
                Inclusive of all taxes (GST {formatPrice(totals.tax)})
              </p>
            )}
            {savings && parseMoney(savings) > 0 && (
              <p className="pt-1 text-[13px] font-semibold text-forest-600">
                You save {formatPrice(savings)} on this order
              </p>
            )}
          </>
        ) : (
          <MoneyRow label={`Subtotal (${cart.itemCount} items)`} value={formatPrice(cart.subtotal)} />
        )}
      </div>
    </div>
  );
}

/**
 * Free shipping, as one sentence.
 *
 * The meter it replaces was a full-width orange progress bar that shouted at a
 * shopper who had already qualified — a promotional component on a page where
 * the shopper has stopped shopping. Below the threshold the remaining amount is
 * genuinely actionable, so a thin rail stays; above it there is nothing to
 * progress towards and the bar goes away entirely.
 *
 * The threshold and remainder are read straight from the API totals; nothing
 * about the shipping rule is decided here.
 */
function FreeShippingNote({ cart }: { cart: Cart }) {
  const totals = cart.totals;
  const threshold = totals?.freeShippingThreshold ?? null;
  if (threshold == null) return null;

  const amountToFree = totals?.amountToFreeShipping ?? null;
  const sub = parseMoney(totals?.subtotal ?? cart.subtotal);
  const qualified = amountToFree != null ? amountToFree <= 0 : sub >= threshold;
  const progress = Math.min(100, Math.max(0, (sub / threshold) * 100));

  if (qualified) {
    return (
      <p className="flex items-center gap-2 text-[13px] font-medium text-forest-600" role="status">
        <Truck className="h-4 w-4 shrink-0" aria-hidden />
        Free delivery applied
      </p>
    );
  }

  return (
    <div className="space-y-1.5" role="status">
      <p className="flex items-center gap-2 text-[13px] text-surface-ink-muted">
        <Truck className="h-4 w-4 shrink-0" aria-hidden />
        <span>
          Add{' '}
          <strong className="font-semibold text-surface-ink">
            {formatPrice(amountToFree ?? threshold - sub)}
          </strong>{' '}
          more for free delivery
        </span>
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-joy-500 transition-[width] duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
