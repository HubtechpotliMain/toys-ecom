'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@repo/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@repo/ui/sheet';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { ShoppingBag } from 'lucide-react';
import { useCartUI } from '@/stores/cart-store';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/hooks/use-auth';
import { CartItemRow } from './CartItemRow';
import { CartCouponField } from './CartCouponField';
import { FreeShippingBar } from './FreeShippingBar';
import { CartTrustStrip } from './CartTrustStrip';
import { CartUndoToast } from './CartUndoToast';
import { formatPrice } from '@/lib/format';

export function CartDrawer() {
  const { isOpen, closeCart } = useCartUI();
  const {
    cart,
    updateItem,
    removeItem,
    saveForLater,
    applyCoupon,
    removeCoupon,
    isApplyingCoupon,
    isLoading,
    undoItem,
    undoRemove,
  } = useCart();
  const { isAuthenticated } = useAuth();

  return (
    <>
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
        <SheetContent
          side="right"
          className="flex w-full max-w-md flex-col border-l border-border/60 bg-surface-snow p-0 shadow-floating [&>button]:hidden"
          aria-label="Shopping cart"
        >
          <SheetHeader className="border-b border-border/60 px-4 py-4 text-left">
            <SheetTitle>Cart {cart ? `(${cart.itemCount})` : ''}</SheetTitle>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-4">
            {isLoading && !cart ? (
              <p className="text-center text-muted-foreground">Loading cart...</p>
            ) : !cart?.items.length ? (
              <EmptyStateIllustrated
                title="Your cart is empty"
                description="Add some toys to get started!"
                icon={ShoppingBag}
                primaryAction={{ label: 'Shop now', href: '/products', onClick: closeCart }}
              />
            ) : (
              <>
                <FreeShippingBar subtotal={cart.subtotal} totals={cart.totals} className="mb-4" />
                <motion.ul layout className="space-y-1">
                  {cart.items.map((item) => (
                    <li key={item.id}>
                      <CartItemRow
                        item={item}
                        compact
                        onUpdate={(itemId, quantity) => updateItem({ itemId, quantity })}
                        onRemove={removeItem}
                        onSaveForLater={saveForLater}
                      />
                    </li>
                  ))}
                </motion.ul>
              </>
            )}
          </div>

          {cart && cart.items.length > 0 && (
            <div className="border-t border-border/60 p-4">
              <CartCouponField
                appliedCoupon={cart.appliedCoupon}
                onApply={(code) => applyCoupon(code)}
                onRemove={() => removeCoupon()}
                isApplying={isApplyingCoupon}
                requiresAuth={!isAuthenticated}
              />
              <div className="mb-4 mt-3 flex justify-between text-sm" aria-live="polite">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold">
                  {formatPrice(cart.totals?.grandTotal ?? cart.subtotal)}
                </span>
              </div>
              <CartTrustStrip compact />
              <div className="mt-4 flex flex-col gap-2">
                <Button asChild size="lg" className="min-h-11 bg-joy-700 hover:bg-joy-600" onClick={closeCart}>
                  <Link href="/checkout">Checkout</Link>
                </Button>
                <Button asChild variant="outline" className="min-h-11" onClick={closeCart}>
                  <Link href="/cart">View cart</Link>
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
      <CartUndoToast item={undoItem} onUndo={undoRemove} />
    </>
  );
}
