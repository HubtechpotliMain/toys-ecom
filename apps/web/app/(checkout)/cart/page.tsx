'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/common/PageHeader';
import { CartItemRow } from '@/components/cart/CartItemRow';
import { CartSummary } from '@/components/cart/CartSummary';
import { SavedForLaterSection } from '@/components/cart/SavedForLaterSection';
import { CartUndoToast } from '@/components/cart/CartUndoToast';
import { CartRecommendations } from '@/components/cart/CartRecommendations';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { ShoppingBag } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { formatPrice } from '@/lib/format';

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
    return <ProductGridSkeleton count={1} />;
  }

  const hasItems = (cart?.items.length ?? 0) > 0;
  const hasSaved = (cart?.savedItems.length ?? 0) > 0;

  if (!hasItems && !hasSaved) {
    return (
      <>
        <PageHeader title="Shopping Cart" />
        <EmptyStateIllustrated
          title="Your cart is empty"
          description="Add some toys to get started!"
          icon={ShoppingBag}
          primaryAction={{ label: 'Browse products', href: '/products' }}
        />
      </>
    );
  }

  const total = cart?.totals?.grandTotal ?? cart?.subtotal ?? '0';

  return (
    <>
      <PageHeader
        title="Shopping Cart"
        description={hasItems ? `${cart!.itemCount} item${cart!.itemCount !== 1 ? 's' : ''}` : undefined}
      />
      <div className="grid gap-8 pb-24 lg:grid-cols-3 lg:pb-8">
        <div className="lg:col-span-2">
          {hasItems &&
            cart!.items.map((item) => (
              <CartItemRow
                key={item.id}
                item={item}
                onUpdate={(itemId, quantity) => updateItem({ itemId, quantity })}
                onRemove={removeItem}
                onSaveForLater={saveForLater}
              />
            ))}
          {cart && (
            <SavedForLaterSection
              items={cart.savedItems}
              onRestore={restoreSaved}
              onRemove={removeSaved}
            />
          )}
          <CartRecommendations />
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          {cart && (
            <CartSummary
              cart={cart}
              onApplyCoupon={(code) => isAuthenticated && applyCoupon(code)}
              onRemoveCoupon={() => removeCoupon()}
              isApplyingCoupon={isApplyingCoupon}
            />
          )}
        </div>
      </div>

      {hasItems && (
        <div className="fixed inset-x-0 bottom-0 z-sticky border-t border-border/60 bg-surface-cloud/95 p-4 shadow-lift backdrop-blur-md lg:hidden">
          <div className="mb-2 flex items-center justify-between text-body-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="text-body-lg font-semibold text-joy-700" aria-live="polite">
              {formatPrice(total)}
            </span>
          </div>
          <Button asChild size="lg" className="min-h-11 w-full">
            <Link href="/checkout">Proceed to checkout</Link>
          </Button>
        </div>
      )}

      <CartUndoToast item={undoItem} onUndo={undoRemove} />
    </>
  );
}
