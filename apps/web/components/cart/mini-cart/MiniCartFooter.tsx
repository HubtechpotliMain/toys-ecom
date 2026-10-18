'use client';

import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { formatPrice } from '@/lib/format';
import type { Cart } from '@repo/types';
import { cn } from '@/lib/utils';

interface MiniCartFooterProps {
  cart: Cart;
  onClose: () => void;
}

export function MiniCartFooter({ cart, onClose }: MiniCartFooterProps) {
  const subtotal = cart.totals?.grandTotal ?? cart.subtotal;
  const shippingNote =
    cart.totals?.amountToFreeShipping != null && cart.totals.amountToFreeShipping > 0
      ? `Add ${formatPrice(cart.totals.amountToFreeShipping)} more for free delivery`
      : 'Delivery calculated at checkout';

  return (
    <div
      className={cn(
        'shrink-0 border-t border-border/40 bg-surface-snow/95 p-5 backdrop-blur-sm',
        'pb-[max(1.25rem,env(safe-area-inset-bottom))]',
      )}
    >
      <div className="mb-3 flex items-center justify-between text-sm" aria-live="polite">
        <span className="text-muted-foreground">Subtotal</span>
        <span className="text-lg font-bold text-surface-ink">{formatPrice(subtotal)}</span>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">{shippingNote}</p>
      <div className="flex flex-col gap-2">
        <Button
          asChild
          size="lg"
          className="min-h-11 w-full bg-spark-500 text-surface-ink hover:bg-spark-600"
          onClick={onClose}
        >
          <Link href="/checkout">Proceed to Checkout</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="min-h-11 w-full" onClick={onClose}>
          <Link href="/cart">View Shopping Bag</Link>
        </Button>
      </div>
    </div>
  );
}
