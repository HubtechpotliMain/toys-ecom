'use client';

import { useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Sheet, SheetContent } from '@repo/ui/sheet';
import { MiniCartHeader } from '@/components/cart/mini-cart/MiniCartHeader';
import { MiniCartItem } from '@/components/cart/mini-cart/MiniCartItem';
import { MiniCartFooter } from '@/components/cart/mini-cart/MiniCartFooter';
import { EmptyCartState } from '@/components/cart/mini-cart/EmptyCartState';
import { FreeShippingBar } from '@/components/cart/FreeShippingBar';
import { CartUndoToast } from '@/components/cart/CartUndoToast';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useCartUI } from '@/stores/cart-store';
import { useCart } from '@/hooks/use-cart';
import { cn } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';

function MiniCartBody() {
  const { closeCart } = useCartUI();
  const {
    cart,
    updateItem,
    removeItem,
    isLoading,
    undoItem,
    undoRemove,
  } = useCart();

  const itemCount = cart?.itemCount ?? 0;
  const hasItems = (cart?.items.length ?? 0) > 0;

  return (
    <>
      <MiniCartHeader itemCount={itemCount} onClose={closeCart} />

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        {isLoading && !cart ? (
          <LoadingRows rows={2} className="space-y-2 py-2" />
        ) : !hasItems ? (
          <EmptyCartState onContinue={closeCart} />
        ) : (
          <>
            {cart ? (
              <FreeShippingBar subtotal={cart.subtotal} totals={cart.totals} className="mb-3 mx-2" />
            ) : null}
            <ul className="space-y-1">
              <AnimatePresence initial={false}>
                {cart?.items.map((item) => (
                  <MiniCartItem
                    key={item.id}
                    item={item}
                    onUpdate={(itemId, quantity) => updateItem({ itemId, quantity })}
                    onRemove={removeItem}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}
      </div>

      {hasItems && cart ? <MiniCartFooter cart={cart} onClose={closeCart} /> : null}
      <CartUndoToast item={undoItem} onUndo={undoRemove} />
    </>
  );
}

export function MiniCartDrawer() {
  const { isOpen, closeCart } = useCartUI();
  const isMobile = useMediaQuery('(max-width: 1023px)');

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) closeCart();
    },
    [closeCart],
  );

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        aria-label="Shopping bag"
        className={cn(
          'flex flex-col gap-0 border-border/40 bg-surface-snow p-0 shadow-floating [&>button]:hidden',
          'data-[state=open]:duration-[250ms] data-[state=closed]:duration-150',
          isMobile
            ? 'max-h-[92dvh] rounded-t-friendly pb-0'
            : 'h-full w-full max-w-[420px]',
        )}
      >
        {isOpen ? <MiniCartBody /> : null}
      </SheetContent>
    </Sheet>
  );
}
