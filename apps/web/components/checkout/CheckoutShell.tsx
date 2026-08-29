'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { addressSchema, type Address, type CheckoutStep } from '@repo/types';
import { z } from 'zod';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { useCart } from '@/hooks/use-cart';
import { useCheckout } from '@/hooks/use-checkout';
import { checkoutApi, cartApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { CheckoutProgress } from './CheckoutProgress';
import { CheckoutOrderSummary } from './CheckoutOrderSummary';
import { CartTrustStrip } from '@/components/cart/CartTrustStrip';
import { useAuth } from '@/hooks/use-auth';
import { useSearchParams } from 'next/navigation';
import { CheckoutAuthInline } from './CheckoutAuthInline';

const addressFormSchema = z.object({
  shippingAddress: addressSchema,
  guestEmail: z.string().email().optional().or(z.literal('')),
});

export function CheckoutShell() {
  const router = useRouter();
  const { cart } = useCart();
  const { isAuthenticated } = useAuth();
  const checkout = useCheckout();
  const [error, setError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);

  const form = useForm<z.infer<typeof addressFormSchema>>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: {
      shippingAddress: {
        country: 'IN',
        type: 'home',
        ...(checkout.shippingAddress ?? {}),
      } as Address,
      guestEmail: checkout.guestEmail,
    },
  });

  const searchParams = useSearchParams();
  const buyNowVariantId = searchParams.get('buyNowVariantId');
  const buyNowQuantity = searchParams.get('buyNowQuantity');

  useEffect(() => {
    if (buyNowVariantId) {
      checkout.setBuyNow(buyNowVariantId, buyNowQuantity ? parseInt(buyNowQuantity, 10) : 1);
    } else {
      checkout.setBuyNow(null, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyNowVariantId, buyNowQuantity]);

  useEffect(() => {
    if (!buyNowVariantId && !cart?.items.length && checkout.step === 'address') {
      router.replace('/cart');
    }
  }, [cart, checkout.step, router, buyNowVariantId]);

  // Buy Now never touches the persisted cart, so before `checkout.validation` exists
  // (i.e. before the shopper has authenticated and submitted an address) there was no
  // way to show the real product/price — the order summary fell back to the unrelated
  // persisted cart, which is empty for a pure Buy Now shopper (₹0 MRP/Total bug).
  // This preview resolves the authoritative price straight from the variant, same as
  // the server does at validate/create-order time.
  const buyNowPreview = useQuery({
    queryKey: ['checkout-buy-now-preview', buyNowVariantId, buyNowQuantity],
    queryFn: async () => {
      const res = await cartApi.preview(
        {
          buyNowVariantId: buyNowVariantId!,
          buyNowQuantity: buyNowQuantity ? parseInt(buyNowQuantity, 10) : 1,
        },
        clientAuth.getAccessToken(),
        clientAuth.ensureGuestId(),
      );
      return res.data;
    },
    enabled: !!buyNowVariantId,
    staleTime: 30_000,
  });

  const lookupPin = async (pin: string) => {
    if (pin.length !== 6) return;
    setPinLoading(true);
    try {
      const res = await checkoutApi.pincodeLookup(pin);
      if (res.data) {
        form.setValue('shippingAddress.city', res.data.city);
        form.setValue('shippingAddress.state', res.data.state);
        checkout.setPincode(pin);
      }
    } catch {
      /* manual entry */
    } finally {
      setPinLoading(false);
    }
  };

  const goNext = async () => {
    setError(null);
    if (checkout.step === 'address') {
      const valid = await form.trigger();
      if (!valid) return;
      const values = form.getValues();
      if (!isAuthenticated && !values.guestEmail) {
        setError('Email is required for guest checkout');
        return;
      }
      checkout.setShippingAddress(values.shippingAddress);
      checkout.setGuestEmail(values.guestEmail ?? '');
      checkout.setPincode(values.shippingAddress.postalCode);
      try {
        // Previously unguarded — a validation failure (e.g. unserviceable pincode, a 5xx)
        // threw here and was never caught, so the button just appeared to do nothing:
        // isValidating settles back to false, but no error is shown and the step never
        // advances.
        await checkout.validateCheckout();
        checkout.setStep('delivery');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not validate address');
      }
      return;
    }
    if (checkout.step === 'delivery') {
      checkout.setStep('payment');
      return;
    }
    if (checkout.step === 'payment') {
      checkout.setStep('review');
      return;
    }
    if (checkout.step === 'review') {
      try {
        const result = await checkout.completeCheckout();
        if (result.type === 'cod' && result.order) {
          router.push(`/checkout/success?order=${result.order.orderNumber}`);
          return;
        }
        if (result.type === 'online' && result.orderId) {
          const verified = await checkout.verifyPayment(result.orderId);
          if (verified?.paymentStatus === 'captured') {
            router.push(`/checkout/success?order=${verified.orderNumber}`);
          } else {
            router.push(`/checkout/callback?order_id=cf_${result.order.orderNumber}`);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Checkout failed');
      }
    }
  };

  if (!buyNowVariantId && !cart?.items.length) {
    return <p className="text-center text-muted-foreground">Your cart is empty.</p>;
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-6">
        
        {!isAuthenticated ? (
          <CheckoutAuthInline onAuthenticated={() => checkout.setStep('address')} />
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-sm text-joy-700 font-medium">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-joy-100 text-joy-700">✓</span>
              Signed in securely
            </div>

            <CheckoutProgress current={checkout.step} />
            
            {checkout.step === 'address' && (
              <Card>
                <CardHeader><CardTitle>Shipping address</CardTitle></CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-2">
                <Label>Full name</Label>
                <Input {...form.register('shippingAddress.fullName')} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input type="tel" inputMode="tel" autoComplete="tel" {...form.register('shippingAddress.phone')} />
              </div>
              <div className="space-y-2">
                <Label>PIN code</Label>
                <Input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoComplete="postal-code"
                  {...form.register('shippingAddress.postalCode')}
                  onBlur={(e) => lookupPin(e.target.value)}
                />
                {pinLoading && <p className="text-xs text-muted-foreground">Looking up PIN...</p>}
              </div>
              <div className="sm:col-span-2 space-y-2">
                <Label>Address line 1</Label>
                <Input {...form.register('shippingAddress.line1')} />
              </div>
              <div className="space-y-2">
                <Label>City</Label>
                <Input {...form.register('shippingAddress.city')} />
              </div>
              <div className="space-y-2">
                <Label>State</Label>
                <Input {...form.register('shippingAddress.state')} />
              </div>
              </CardContent>
            </Card>
          )}
        {checkout.step === 'delivery' && (
          <Card>
            <CardHeader><CardTitle>Delivery</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">Standard delivery to {checkout.shippingAddress?.postalCode}</p>
              <p className="text-sm text-muted-foreground">
                Estimated delivery:{' '}
                {checkout.validation?.estimatedDeliveryDays
                  ? `${checkout.validation.estimatedDeliveryDays} business days`
                  : '3–7 business days'}
              </p>
              <p className="text-sm font-medium">
                Shipping: {checkout.validation?.shippingAmount === '0.00' ? 'FREE' : `₹${checkout.validation?.shippingAmount}`}
              </p>
            </CardContent>
          </Card>
        )}
        {checkout.step === 'payment' && (
          <Card>
            <CardHeader><CardTitle>Payment method</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <label className="flex cursor-pointer items-center gap-3 rounded-friendly border p-4">
                <input
                  type="radio"
                  name="payment"
                  checked={checkout.paymentMethod === 'online'}
                  onChange={() => checkout.setPaymentMethod('online')}
                />
                <span>Pay online (UPI, Cards, Net Banking, Wallets)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-friendly border p-4">
                <input
                  type="radio"
                  name="payment"
                  checked={checkout.paymentMethod === 'cod'}
                  onChange={() => checkout.setPaymentMethod('cod')}
                />
                <span>Cash on Delivery</span>
              </label>
            </CardContent>
          </Card>
        )}
        {checkout.step === 'review' && (
          <Card>
            <CardHeader><CardTitle>Review your order</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>Ship to:</strong> {checkout.shippingAddress?.fullName}, {checkout.shippingAddress?.line1}</p>
              <p><strong>Payment:</strong> {checkout.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online'}</p>
              <div className="space-y-2 pt-2">
                <Label>Gift message (optional)</Label>
                <Input
                  value={checkout.giftMessage}
                  onChange={(e) => checkout.setGiftOptions({ giftMessage: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>
        )}
        {error && <p className="mt-4 text-sm text-destructive" role="alert">{error}</p>}
        <div className="mt-6 flex gap-3">
          {checkout.step !== 'address' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const order: CheckoutStep[] = ['address', 'delivery', 'payment', 'review'];
                const idx = order.indexOf(checkout.step);
                if (idx > 0) checkout.setStep(order[idx - 1]!);
              }}
            >
              Back
            </Button>
          )}
          <Button
            type="button"
            className="min-h-11 flex-1 bg-joy-700 hover:bg-joy-600"
            disabled={checkout.isValidating || checkout.isPlacing}
            onClick={goNext}
          >
            {checkout.step === 'review'
              ? checkout.isPlacing
                ? 'Processing...'
                : checkout.paymentMethod === 'cod'
                  ? 'Place order'
                  : 'Pay now'
              : 'Continue'}
          </Button>
        </div>
          </div>
        )}
        
        <CartTrustStrip />
      </div>
      <div className="lg:sticky lg:top-24 lg:self-start">
        <CheckoutOrderSummary
          cart={(checkout.validation?.cart ?? (buyNowVariantId ? buyNowPreview.data : undefined) ?? cart)!}
          validation={checkout.validation}
          loading={buyNowVariantId ? buyNowPreview.isLoading : false}
        />
      </div>
    </div>
  );
}
