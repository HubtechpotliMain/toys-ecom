'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Minus, Plus, Trash2, ShoppingBag } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { useCartUI } from '@/stores/cart-store';
import { useCart } from '@/hooks/use-cart';
import { formatPrice, variantLabel } from '@/lib/format';

export function CartDrawer() {
  const { isOpen, closeCart } = useCartUI();
  const { cart, updateItem, removeItem, isLoading } = useCart();

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50"
            onClick={closeCart}
            aria-hidden
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-background shadow-xl"
            role="dialog"
            aria-label="Shopping cart"
          >
            <div className="flex items-center justify-between border-b px-4 py-4">
              <h2 className="text-lg font-semibold">
                Cart {cart ? `(${cart.itemCount})` : ''}
              </h2>
              <Button variant="ghost" size="icon" onClick={closeCart} aria-label="Close cart">
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isLoading && !cart ? (
                <p className="text-center text-muted-foreground">Loading cart...</p>
              ) : !cart?.items.length ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ShoppingBag className="mb-4 h-12 w-12 text-muted-foreground" />
                  <p className="font-medium">Your cart is empty</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add some toys to get started!
                  </p>
                  <Button asChild className="mt-4" onClick={closeCart}>
                    <Link href="/products">Shop now</Link>
                  </Button>
                </div>
              ) : (
                <ul className="space-y-4">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex gap-3">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                        {item.imageUrl ? (
                          <Image
                            src={item.imageUrl}
                            alt={item.productName}
                            fill
                            className="object-cover"
                            sizes="80px"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            No img
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col">
                        <p className="text-sm font-medium line-clamp-2">{item.productName}</p>
                        {Object.keys(item.variantAttributes).length > 0 && (
                          <p className="text-xs text-muted-foreground">
                            {variantLabel(item.variantAttributes)}
                          </p>
                        )}
                        <p className="mt-1 text-sm font-semibold">{formatPrice(item.price)}</p>
                        <div className="mt-auto flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() =>
                              updateItem({
                                itemId: item.id,
                                quantity: Math.max(1, item.quantity - 1),
                              })
                            }
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-6 text-center text-sm">{item.quantity}</span>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() =>
                              updateItem({ itemId: item.id, quantity: item.quantity + 1 })
                            }
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="ml-auto h-7 w-7 text-destructive"
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart && cart.items.length > 0 && (
              <div className="border-t p-4">
                <div className="mb-4 flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold">{formatPrice(cart.subtotal)}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <Button asChild size="lg" onClick={closeCart}>
                    <Link href="/checkout">Checkout</Link>
                  </Button>
                  <Button asChild variant="outline" onClick={closeCart}>
                    <Link href="/cart">View cart</Link>
                  </Button>
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
