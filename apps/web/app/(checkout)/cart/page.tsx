'use client';

import { PageHeader } from '@/components/common/PageHeader';
import { CartItemRow } from '@/components/cart/CartItemRow';
import { CartSummary } from '@/components/cart/CartSummary';
import { EmptyState } from '@/components/common/EmptyState';
import { useCart } from '@/hooks/use-cart';
import { ProductGridSkeleton } from '@/components/common/LoadingSkeleton';

export default function CartPage() {
  const { cart, isLoading, updateItem, removeItem } = useCart();

  if (isLoading && !cart) {
    return <ProductGridSkeleton count={1} />;
  }

  if (!cart?.items.length) {
    return (
      <>
        <PageHeader title="Shopping Cart" />
        <EmptyState title="Your cart is empty" description="Add some toys to get started!" />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Shopping Cart" description={`${cart.itemCount} item${cart.itemCount !== 1 ? 's' : ''}`} />
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {cart.items.map((item) => (
            <CartItemRow
              key={item.id}
              item={item}
              onUpdate={(itemId, quantity) => updateItem({ itemId, quantity })}
              onRemove={removeItem}
            />
          ))}
        </div>
        <div>
          <CartSummary cart={cart} />
        </div>
      </div>
    </>
  );
}
