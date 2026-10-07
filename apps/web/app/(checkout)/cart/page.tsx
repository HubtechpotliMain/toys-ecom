'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CartItemRow } from '@/components/cart/CartItemRow';
import { CartSummary } from '@/components/cart/CartSummary';
import { CartEmptyState } from '@/components/cart/CartEmptyState';
import { SavedForLaterSection } from '@/components/cart/SavedForLaterSection';
import { CartUndoToast } from '@/components/cart/CartUndoToast';
import { CartRecommendations } from '@/components/cart/CartRecommendations';
import { Section, StickyBar, StickyBarTotal } from '@/components/checkout/CheckoutUI';
import { Button } from '@repo/ui/button';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { formatPrice, parseMoney } from '@/lib/format';

/**
 * The cart, on the same design system as checkout.
 *
 * It is the first screen of one continuous purchase journey, so it uses the
 * same section bands, the same summary panel and the same sticky bar the four
 * checkout steps use. Nothing about cart behaviour changed here: every handler
 * still comes straight from `useCart`.
 */

function CartSkeleton() {
  return (
    <div className="grid gap-5 sm:gap-6 lg:grid-cols-5 lg:gap-8" aria-busy="true" aria-label="Loading your cart">
      <div className="space-y-4 lg:col-span-3">
        <div className="-mx-4 space-y-4 border-y border-border/70 bg-surface-snow p-4 sm:mx-0 sm:rounded-friendly sm:border">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-4">
              <div className="h-20 w-20 animate-pulse rounded-button bg-muted" />
              <div className="flex-1 space-y-3">
                <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                <div className="h-9 w-28 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="lg:col-span-2">
        <div className="-mx-4 h-48 animate-pulse border-y border-border/70 bg-surface-snow sm:mx-0 sm:rounded-friendly sm:border" />
      </div>
    </div>
  );
}

/** The page lockup. Matches checkout's: an eyebrow, then the working heading. */
function CartHeading({ itemCount }: { itemCount: number }) {
  return (
    <div className="mb-5">
      <p className="text-[15px] font-semibold uppercase tracking-[0.1em] text-surface-ink-muted">
        Your cart
      </p>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-surface-ink sm:text-[26px]">
          Shopping cart
        </h1>
        {itemCount > 0 ? (
          <p className="shrink-0 text-[13px] font-medium tabular-nums text-surface-ink-muted">
            {itemCount} item{itemCount !== 1 ? 's' : ''}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function CartPage() {
  const {
    cart,
    isLoading,
    updateItem,
    removeItem,
    saveForLater,
    restoreSaved,
    removeSaved,
    applyCoupon,
    removeCoupon,
    isApplyingCoupon,
    undoItem,
    undoRemove,
  } = useCart();
  const { isAuthenticated } = useAuth();

  if (isLoading && !cart) {
    return (
      <>
        <CartHeading itemCount={0} />
        <CartSkeleton />
      </>
    );
  }

  const hasItems = (cart?.items.length ?? 0) > 0;
  const hasSaved = (cart?.savedItems.length ?? 0) > 0;

  if (!hasItems && !hasSaved) {
    return (
      <>
        <CartHeading itemCount={0} />
        <CartEmptyState />
        <CartUndoToast item={undoItem} onUndo={undoRemove} />
      </>
    );
  }

  const total = cart?.totals?.grandTotal ?? cart?.subtotal ?? '0';
  const savings = cart?.totals?.savings ? parseMoney(cart.totals.savings) : 0;
  const itemCount = cart?.itemCount ?? 0;

  return (
    <>
      <CartHeading itemCount={itemCount} />

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-5 lg:gap-8">
        <div className="min-w-0 space-y-5 lg:col-span-3">
          {hasItems && cart ? (
            <Section title="Items" flush>
              <div className="divide-y divide-border/70 px-4">
                {cart.items.map((item) => (
                  <CartItemRow
                    key={item.id}
                    item={item}
                    onUpdate={(itemId, quantity) => updateItem({ itemId, quantity })}
                    onRemove={removeItem}
                    onSaveForLater={saveForLater}
                  />
                ))}
              </div>
            </Section>
          ) : (
            <p className="-mx-4 border-y border-border/70 bg-surface-snow px-4 py-6 text-center text-[14px] text-surface-ink-muted sm:mx-0 sm:rounded-friendly sm:border">
              Nothing in your cart right now. Your saved items are below.
            </p>
          )}

          {cart ? (
            <SavedForLaterSection items={cart.savedItems} onRestore={restoreSaved} onRemove={removeSaved} />
          ) : null}
        </div>

        <aside className="min-w-0 lg:col-span-2 lg:sticky lg:top-24 lg:self-start">
          {cart ? (
            <CartSummary
              cart={cart}
              onApplyCoupon={(code) => isAuthenticated && applyCoupon(code)}
              onRemoveCoupon={() => removeCoupon()}
              isApplyingCoupon={isApplyingCoupon}
            />
          ) : null}
        </aside>
      </div>

      {/* After the summary on every breakpoint: on phones the rail used to sit
          between the items and the totals, pushing the order summary below the
          fold of what the shopper came to check. */}
      <div className="mt-6 lg:mt-8">
        <CartRecommendations />
      </div>

      {hasItems ? (
        <StickyBar className="lg:hidden">
          <StickyBarTotal
            label={`Total · ${itemCount} item${itemCount !== 1 ? 's' : ''}`}
            value={formatPrice(total)}
            note={
              savings > 0 ? (
                <p className="text-[11px] font-medium text-forest-600">
                  saving {formatPrice(savings)}
                </p>
              ) : undefined
            }
          />
          <Button
            asChild
            className="h-[52px] min-w-0 flex-1 bg-spark-500 px-3 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
          >
            <Link href="/checkout">
              <span className="truncate">Checkout</span>
              <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden />
            </Link>
          </Button>
        </StickyBar>
      ) : null}

      <CartUndoToast item={undoItem} onUndo={undoRemove} />
    </>
  );
}
