'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { checkoutValidateSchema, type CheckoutValidateInput } from '@repo/types';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { orderApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CheckoutForm() {
  const router = useRouter();
  const { cart } = useCart();
  const [error, setError] = useState<string | null>(null);
  const [totals, setTotals] = useState<{
    shippingAmount: string;
    taxAmount: string;
    discountAmount: string;
    totalAmount: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutValidateInput>({
    resolver: zodResolver(checkoutValidateSchema),
    defaultValues: {
      shippingAddress: { country: 'IN' },
      couponCode: '',
    },
  });

  const validateCheckout = async (data: CheckoutValidateInput) => {
    const token = clientAuth.getAccessToken();
    const guestId = clientAuth.ensureGuestId();
    const res = await orderApi.validateCheckout(data, token, guestId);
    if (res.data) {
      setTotals({
        shippingAmount: res.data.shippingAmount,
        taxAmount: res.data.taxAmount,
        discountAmount: res.data.discountAmount,
        totalAmount: res.data.totalAmount,
      });
    }
    return res.data;
  };

  const onSubmit = async (data: CheckoutValidateInput) => {
    setError(null);
    try {
      await validateCheckout(data);
      const token = clientAuth.getAccessToken();
      const guestId = clientAuth.ensureGuestId();
      const res = await orderApi.createOrder(
        {
          shippingAddress: data.shippingAddress,
          billingAddress: data.billingAddress,
          couponCode: data.couponCode,
          idempotencyKey: generateIdempotencyKey(),
          paymentMethod: 'online',
        },
        token,
        guestId,
      );
      if (res.data) {
        router.push(`/checkout/success?order=${res.data.orderNumber}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  if (!cart?.items.length) {
    return (
      <p className="text-center text-muted-foreground">Your cart is empty. Add items to checkout.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-8 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Shipping Address</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="fullName">Full name</Label>
              <Input id="fullName" {...register('shippingAddress.fullName')} />
              {errors.shippingAddress?.fullName && (
                <p className="text-sm text-destructive">{errors.shippingAddress.fullName.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...register('shippingAddress.phone')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="postalCode">PIN code</Label>
              <Input id="postalCode" {...register('shippingAddress.postalCode')} />
            </div>
            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="line1">Address line 1</Label>
              <Input id="line1" {...register('shippingAddress.line1')} />
            </div>
            <div className="sm:col-span-2 space-y-2">
              <Label htmlFor="line2">Address line 2 (optional)</Label>
              <Input id="line2" {...register('shippingAddress.line2')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input id="city" {...register('shippingAddress.city')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Input id="state" {...register('shippingAddress.state')} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Coupon code</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input placeholder="Enter coupon" {...register('couponCode')} />
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSubmit(validateCheckout)()}
              >
                Apply
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div>
        <Card className="sticky top-24">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal ({cart.itemCount} items)</span>
              <span>{formatPrice(cart.subtotal)}</span>
            </div>
            {totals && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Shipping</span>
                  <span>{formatPrice(totals.shippingAmount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Tax (GST)</span>
                  <span>{formatPrice(totals.taxAmount)}</span>
                </div>
                {parseFloat(totals.discountAmount) > 0 && (
                  <div className="flex justify-between text-sm text-success">
                    <span>Discount</span>
                    <span>-{formatPrice(totals.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-3 font-semibold">
                  <span>Total</span>
                  <span>{formatPrice(totals.totalAmount)}</span>
                </div>
              </>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
              {isSubmitting ? 'Processing...' : 'Place Order'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
