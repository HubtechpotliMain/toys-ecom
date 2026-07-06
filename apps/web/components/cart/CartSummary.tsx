'use client';

import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { formatPrice } from '@/lib/format';
import type { Cart } from '@repo/types';

interface CartSummaryProps {
  cart: Cart;
  showCheckout?: boolean;
}

export function CartSummary({ cart, showCheckout = true }: CartSummaryProps) {
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <h2 className="text-lg font-semibold">Order Summary</h2>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Subtotal ({cart.itemCount} items)</span>
          <span className="font-medium">{formatPrice(cart.subtotal)}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Shipping and taxes calculated at checkout
        </p>
        {showCheckout && (
          <Button asChild size="lg" className="w-full">
            <Link href="/checkout">Proceed to Checkout</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
