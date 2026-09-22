'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { CartItemRow } from '@/components/cart/CartItemRow';
import { CartSummary } from '@/components/cart/CartSummary';
import { CartEmptyState } from '@/components/cart/CartEmptyState';
import { SavedForLaterSection } from '@/components/cart/SavedForLaterSection';
import { CartUndoToast } from '@/components/cart/CartUndoToast';
import { CartRecommendations } from '@/components/cart/CartRecommendations';
import { Button } from '@repo/ui/button';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { formatPrice, parseMoney } from '@/lib/format';

function CartSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-3" aria-busy="true" aria-label="Loading your cart">
      <div className="space-y-4 lg:col-span-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-4 rounded-friendly border border-border/60 bg-surface-snow p-4">
            <div className="h-24 w-24 animate-pulse rounded-friendly bg-muted" />
            <div className="flex-1 space-y-3">
              <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
              <div className="h-9 w-28 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-friendly bg-muted" />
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
        <PageHeader title="Shopping Cart" />
        <CartSkeleton />
      </>
    );
  }

  const hasItems = (cart?.items.length ?? 0) > 0;
  const hasSaved = (cart?.savedItems.length ?? 0) > 0;

  if (!hasItems && !hasSaved) {
    return (
      <>
        <PageHeader title="Shopping Cart" />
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
      <PageHeader
        title="Shopping Cart"
        description={hasItems ? `${itemCount} item${itemCount !== 1 ? 's' : ''}` : 'Saved for later'}
      />
      <div className="grid gap-8 pb-28 lg:grid-cols-3 lg:pb-8">
        <div className="min-w-0 space-y-8 lg:col-span-2">
          {hasItems && cart ? (
            <section
              aria-labelledby="cart-items-heading"
              className="rounded-friendly border border-border/60 bg-surface-snow px-4 shadow-soft sm:px-5"
            >
              <h2 id="cart-items-heading" className="sr-only">
                Items in your cart
              </h2>
              <div className="divide-y divide-border/60">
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
            </section>
          ) : (
            <p className="rounded-friendly border border-dashed border-border bg-surface-snow p-6 text-center text-sm text-muted-foreground">
              Nothing in your cart right now. Your saved items are below.
            </p>
          )}
          {cart ? (
            <SavedForLaterSection items={cart.savedItems} onRestore={restoreSaved} onRemove={removeSaved} />
          ) : null}
        </div>
        <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          {cart ? (
            <CartSummary
              cart={cart}
              onApplyCoupon={(code) => isAuthenticated && applyCoupon(code)}
              onRemoveCoupon={() => removeCoupon()}
              isApplyingCoupon={isApplyingCoupon}
            />
          ) : null}
        </div>
      </div>

      {/* After the summary on every breakpoint: on phones the rail used to sit
          between the items and the totals, pushing the order summary below the
          fold of what the shopper came to check. */}
      <div className="mt-4 pb-4 lg:mt-8">
        <CartRecommendations />
      </div>

      {hasItems ? (
        <div className="fixed inset-x-0 bottom-0 z-sticky border-t border-border/60 bg-surface-snow/95 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 shadow-floating backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                Total · {itemCount} item{itemCount !== 1 ? 's' : ''}
              </p>
              <p className="text-lg font-semibold leading-tight tabular-nums" aria-live="polite">
                {formatPrice(total)}
                {savings > 0 ? (
                  <span className="ml-2 text-xs font-medium text-joy-700">saving {formatPrice(savings)}</span>
                ) : null}
              </p>
            </div>
            <Button asChild size="lg" className="h-12 shrink-0 bg-spark-500 px-6 text-surface-ink hover:bg-spark-600">
              <Link href="/checkout">Checkout</Link>
            </Button>
          </div>
        </div>
      ) : null}

      <CartUndoToast item={undoItem} onUndo={undoRemove} />
    </>
  );
}
