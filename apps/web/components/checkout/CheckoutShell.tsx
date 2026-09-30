'use client';

import { useEffect, useRef, useState } from 'react';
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
import { Badge } from '@repo/ui/badge';
import { useCart } from '@/hooks/use-cart';
import { useCheckout } from '@/hooks/use-checkout';
import { cartSnapshot, fbqInitiateCheckout, rememberPendingOrder } from '@/lib/meta-pixel';
import { checkoutApi, cartApi, accountApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { CheckoutProgress } from './CheckoutProgress';
import { CheckoutOrderSummary } from './CheckoutOrderSummary';
import { CartTrustStrip } from '@/components/cart/CartTrustStrip';
import { useAuth } from '@/hooks/use-auth';
import { useSearchParams } from 'next/navigation';
import { CheckoutAuthInline } from './CheckoutAuthInline';
import { PaymentWindowClosedError } from '@/lib/cashfree-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';
import { IndiaStateCityFields } from '@/components/shared/IndiaStateCityFields';
import { CheckoutReviewItems } from './CheckoutReviewItems';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { ShoppingBag, Truck, Banknote, Smartphone, ShieldCheck, Lock, Pencil } from 'lucide-react';
import { formatPrice, parseMoney } from '@/lib/format';
import {
  blankCheckoutAddress,
  describeAddressErrors,
  toCheckoutAddress,
} from '@/lib/checkout-address';
import { cn } from '@/lib/utils';

const addressFormSchema = z.object({
  shippingAddress: addressSchema,
  guestPhone: z.string().min(10).max(15).optional().or(z.literal('')),
});

export function CheckoutShell() {
  const router = useRouter();
  const { cart, applyCoupon, removeCoupon, isApplyingCoupon, couponRequestError } = useCart();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const checkout = useCheckout();
  const [error, setError] = useState<string | null>(null);
  const [buyNowCouponError, setBuyNowCouponError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  // Amazon/Flipkart-style checkout: a signed-in shopper who already has saved
  // addresses picks one instead of retyping everything they already told us in
  // Account > Addresses. "Add a new address" reveals the manual form.
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [addingNewAddress, setAddingNewAddress] = useState(false);
  const [saveNewAddress, setSaveNewAddress] = useState(true);

  // Meta Pixel InitiateCheckout: once per checkout visit, as soon as the
  // cart has loaded with at least one line.
  useEffect(() => {
    if (isAuthenticated && checkout.step === 'address') {
      // Address selection will be handled by the saved addresses effect
    }
  }, [isAuthenticated, checkout.step, checkout]);

  const [initiateTracked, setInitiateTracked] = useState(false);
  useEffect(() => {
    if (initiateTracked || !cart || cart.items.length === 0) return;
    fbqInitiateCheckout(cartSnapshot(cart));
    setInitiateTracked(true);
  }, [cart, initiateTracked]);

  const form = useForm<z.infer<typeof addressFormSchema>>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: {
      // Normalised, never the raw store/API object: a saved address carries
      // nullable columns (email/line2/landmark) and DB-only fields that
      // addressSchema rejects, and that the shopper can neither see nor fix.
      shippingAddress: checkout.shippingAddress
        ? toCheckoutAddress(checkout.shippingAddress)
        : blankCheckoutAddress(),
      guestPhone: checkout.guestPhone,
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
    queryKey: ['checkout-buy-now-preview', buyNowVariantId, buyNowQuantity, checkout.couponCode],
    queryFn: async () => {
      const res = await cartApi.preview(
        {
          buyNowVariantId: buyNowVariantId!,
          buyNowQuantity: buyNowQuantity ? parseInt(buyNowQuantity, 10) : 1,
          couponCode: checkout.couponCode || undefined,
        },
        clientAuth.getAccessToken(),
        clientAuth.ensureGuestId(),
      );
      return res.data;
    },
    enabled: !!buyNowVariantId,
    staleTime: 30_000,
  });

  useEffect(() => {
    const couponError = buyNowPreview.data?.totals?.couponError;
    if (!couponError || !checkout.couponCode) return;
    // An invalid preview must not remain in checkout state: otherwise the
    // shopper could continue with a full-price order while believing the
    // code would apply. Retain the reason after clearing the rejected code.
    setBuyNowCouponError(couponError);
    checkout.setCouponCode('');
    checkout.setValidation(null);
  }, [buyNowPreview.data?.totals?.couponError, checkout]);

  // Sync the checkout validation state with the persisted cart. If the shopper
  // applies a coupon during the review step (non-BuyNow), `useCart` updates the DB
  // but `checkout.validation` is stale, making the UI appear as if the coupon failed.
  useEffect(() => {
    if (!buyNowVariantId && cart && checkout.validation && checkout.validation.cart) {
      if (cart.appliedCoupon?.code !== checkout.validation.cart.appliedCoupon?.code || cart.totals?.couponDiscount !== checkout.validation.cart.totals?.couponDiscount) {
        checkout.validateCheckout().catch(() => {});
      }
    }
  }, [cart, cart?.appliedCoupon?.code, cart?.totals?.couponDiscount, checkout, buyNowVariantId]);

  const applyCheckoutCoupon = (code: string) => {
    if (!buyNowVariantId) {
      applyCoupon(code);
      return;
    }
    // Buy Now has no persisted cart by design. Applying to /cart/coupon made
    // the API validate the shopper's unrelated (often empty) cart and return
    // 400. Keep the code in checkout state and reprice the actual Buy Now
    // variant through its authoritative preview instead.
    setBuyNowCouponError(null);
    checkout.setCouponCode(code.toUpperCase());
    checkout.setValidation(null);
  };

  const removeCheckoutCoupon = () => {
    if (!buyNowVariantId) {
      removeCoupon();
      return;
    }
    setBuyNowCouponError(null);
    checkout.setCouponCode('');
    checkout.setValidation(null);
  };

  const savedAddresses = useQuery({
    queryKey: ['checkout-saved-addresses'],
    queryFn: async () => {
      // Auth is via HttpOnly cookie forwarded by /api/proxy — '' is the right
      // client-side "token" placeholder, same as the rest of the account pages.
      const res = await accountApi.getAddresses('');
      return res.data ?? [];
    },
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  useEffect(() => {
    const addresses = savedAddresses.data;
    if (!addresses || addresses.length === 0 || selectedAddressId || addingNewAddress) return;
    const preferred = addresses.find((a) => a.isDefault) ?? addresses[0]!;
    setSelectedAddressId(preferred.id ?? null);
    checkout.setShippingAddress(toCheckoutAddress(preferred));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedAddresses.data]);

  const selectAddress = (addr: Address) => {
    setSelectedAddressId(addr.id ?? null);
    setAddingNewAddress(false);
    checkout.setShippingAddress(toCheckoutAddress(addr));
  };

  /**
   * "+ Add a new address" starts from a clean slate. It used to inherit
   * whatever the form was seeded with — i.e. the saved address that was
   * auto-selected — so the new address silently carried that address's `id`
   * and its unrenderable null fields into validation and into the order.
   */
  const startNewAddress = () => {
    setAddingNewAddress(true);
    setSelectedAddressId(null);
    setError(null);
    form.reset({ shippingAddress: blankCheckoutAddress(), guestPhone: form.getValues('guestPhone') });
  };

  /**
   * Going back to the address book re-selects a saved address. Without this,
   * `selectedAddressId` stayed null from "add a new address", so Continue kept
   * validating the (now hidden, now blank) manual form.
   */
  const switchToSavedAddresses = () => {
    setAddingNewAddress(false);
    setError(null);
    const addresses = savedAddresses.data;
    if (!addresses || addresses.length === 0) return;
    selectAddress(addresses.find((a) => a.isDefault) ?? addresses[0]!);
  };

  // In-flight PIN lookup, so a Continue tap that blurred the PIN field waits for
  // city/state to land instead of validating the form while they are still empty.
  const pinLookupRef = useRef<Promise<void> | null>(null);
  const lastLookedUpPin = useRef<string | null>(null);
  // Synchronous re-entrancy lock. `isValidating`/`isPlacing` only flip after a
  // re-render, so two taps in the same tick both used to reach the handler.
  const actionLock = useRef(false);

  const lookupPin = (pin: string) => {
    if (pin.length !== 6 || pin === lastLookedUpPin.current) return;
    lastLookedUpPin.current = pin;
    const run: Promise<void> = runPinLookup(pin).finally(() => {
      if (pinLookupRef.current === run) pinLookupRef.current = null;
    });
    pinLookupRef.current = run;
  };

  const runPinLookup = async (pin: string) => {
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
    if (actionLock.current) return;
    actionLock.current = true;
    try {
      await runStep();
    } finally {
      actionLock.current = false;
    }
  };

  const runStep = async () => {
    setError(null);
    if (checkout.step === 'address') {
      const usingSavedAddress = isAuthenticated && !addingNewAddress && !!selectedAddressId;
      let shippingAddress: Address;
      if (usingSavedAddress) {
        // Already validated when it was saved to the address book — no need to
        // re-run the form's field validation. Still normalised: the store may
        // hold a raw row (nullable columns, DB-only fields) either from this
        // session's address book or from persisted state written before this.
        shippingAddress = toCheckoutAddress((checkout.shippingAddress ?? {}) as Address);
      } else {
        await pinLookupRef.current;
        // Normalise BEFORE validating, so the schema only ever sees the
        // canonical shape — the same one the saved-address path produces.
        const entered = toCheckoutAddress(form.getValues('shippingAddress') ?? {});
        // A manually typed address is not an address-book entry; carrying a
        // stale `id` over would attach the order to somebody else's saved row.
        delete entered.id;
        form.setValue('shippingAddress', entered);
        // shouldFocus scrolls the first invalid field into view — it can be
        // hidden behind the fixed bottom bar on mobile.
        const valid = await form.trigger(undefined, { shouldFocus: true });
        if (!valid) {
          // The message is derived from the schema, not from `form.formState`
          // — that proxy is captured at render time and still holds the
          // pre-trigger errors here, which is how the shopper ended up with a
          // banner that named nothing at all.
          const parsed = addressSchema.safeParse(entered);
          setError(
            describeAddressErrors(
              parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0] ?? '')),
            ),
          );
          return;
        }
        const values = form.getValues();
        if (!isAuthenticated && !values.guestPhone) {
          setError('Phone number is required for guest checkout');
          return;
        }
        shippingAddress = toCheckoutAddress(values.shippingAddress);
        delete shippingAddress.id;
        checkout.setGuestPhone(values.guestPhone ?? '');
      }
      checkout.setShippingAddress(shippingAddress);
      checkout.setPincode(shippingAddress.postalCode);
      try {
        // Previously unguarded — a validation failure (e.g. unserviceable pincode, a 5xx)
        // threw here and was never caught, so the button just appeared to do nothing:
        // isValidating settles back to false, but no error is shown and the step never
        // advances.
        await checkout.validateCheckout();
        // Best-effort: save a manually-entered address to the account for next time,
        // same as Amazon/Flipkart do at checkout. Never blocks the order on failure.
        if (!usingSavedAddress && isAuthenticated && saveNewAddress) {
          accountApi
            .createAddress(
              {
                fullName: shippingAddress.fullName,
                phone: shippingAddress.phone,
                line1: shippingAddress.line1,
                line2: shippingAddress.line2 || undefined,
                city: shippingAddress.city,
                state: shippingAddress.state,
                postalCode: shippingAddress.postalCode,
                country: shippingAddress.country || 'IN',
              },
              '',
            )
            .catch(() => {});
        }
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
        // Snapshot for the Purchase event: the success page cannot read a
        // guest's order back, and the cart is emptied once the order exists.
        if (cart) rememberPendingOrder(cartSnapshot(cart));
        const result = await checkout.completeCheckout();
        if (result.type === 'cod' && result.order) {
          router.push(`/checkout/success?order=${result.order.orderNumber}`);
          return;
        }
        if (result.type === 'online' && result.orderId) {
          // The gateway is navigating the browser to /checkout/callback itself.
          if (result.outcome === 'redirecting') return;
          const verified = await checkout.verifyPayment(result.orderId);
          if (verified?.paymentStatus === 'captured') {
            router.push(`/checkout/success?order=${verified.orderNumber}`);
          } else if (verified?.status === 'failed') {
            router.push(`/checkout/failure?order=${result.order.orderNumber}`);
          } else {
            router.push(`/checkout/callback?order_id=cf_${result.order.orderNumber}`);
          }
        }
      } catch (err) {
        if (err instanceof PaymentWindowClosedError) {
          // Closing the modal is not a failure, but a UPI approval may still
          // be in flight — check once before telling the shopper nothing
          // happened, so a payment that did land is never reported as unpaid.
          const orderId = useCheckoutStore.getState().orderId;
          const verified = orderId ? await checkout.verifyPayment(orderId).catch(() => null) : null;
          if (verified?.paymentStatus === 'captured') {
            router.push(`/checkout/success?order=${verified.orderNumber}`);
            return;
          }
          setError(
            'The payment window was closed before the payment completed. Nothing has been charged — your order is saved, tap Pay now to try again.',
          );
          return;
        }
        const raw = err instanceof Error ? err.message : '';
        if (/insufficient stock/i.test(raw)) {
          setError('One or more items could not be reserved. This can happen when stock changes during checkout. Please refresh and try again.');
          return;
        }
        if (/cannot transition order from/i.test(raw) || /couldn't complete this order/i.test(raw)) {
          checkout.rotateAttempt();
          setError("Unable to place your order. Your cart is safe. Please try again.");
          return;
        }
        setError(raw || "Unable to place your order. Your cart is safe. Please try again.");
      }
    }
  };

  const goBack = () => {
    const order: CheckoutStep[] = ['address', 'delivery', 'payment', 'review'];
    const idx = order.indexOf(checkout.step);
    if (idx > 0) checkout.setStep(order[idx - 1]!);
  };
  const reviewCart = checkout.validation?.cart ?? (buyNowVariantId ? buyNowPreview.data : undefined) ?? cart;
  const payableTotal =
    checkout.validation?.totalAmount ?? reviewCart?.totals?.grandTotal ?? reviewCart?.subtotal ?? '0';
  /**
   * The year is shown whenever the delivery date is not in the current year.
   *
   * Omitting it unconditionally is what let a backend bug ship silently: a date
   * that had drifted to 2027-06-20 rendered as "Sun, 20 Jun" and read as a
   * plausible near-term date. A cross-year delivery estimate is never normal
   * for a domestic parcel, so making it visible turns a hidden defect into an
   * obvious one. The backend already refuses to emit such a date; this is the
   * second line of defence, not the fix.
   */
  const deliveryWindow = (() => {
    const raw = checkout.validation?.deliveryDate;
    if (!raw) return null;
    const date = new Date(`${raw}T00:00:00+05:30`);
    if (Number.isNaN(date.getTime())) return null;
    const currentYear = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
    }).format(new Date());
    const sameYear = raw.slice(0, 4) === currentYear;
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    }).format(date);
  })();
  const primaryLabel =
    checkout.step === 'review'
      ? checkout.isPlacing
        ? 'Processing your order...'
        : checkout.paymentMethod === 'cod'
          ? 'Place order'
          : `Pay ${formatPrice(payableTotal)}`
      : checkout.isValidating
        ? 'Checking…'
        : 'Continue';

  if (!buyNowVariantId && !cart?.items.length) {
    return (
      <EmptyStateIllustrated
        title="Nothing to check out yet"
        description="Your cart is empty. Add a toy and come straight back here."
        icon={ShoppingBag}
        primaryAction={{ label: 'Browse toys', href: '/products' }}
        secondaryAction={{ label: 'View wishlist', href: '/wishlist' }}
      />
    );
  }

  return (
    <div className="grid gap-8 pb-24 sm:pb-0 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-6">
        
        {isAuthLoading ? (
          <Card>
            <CardContent className="py-8">
              <div className="flex items-center justify-center gap-2 text-muted-foreground">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-joy-600 border-t-transparent" />
                <span>Checking your session…</span>
              </div>
            </CardContent>
          </Card>
        ) : !isAuthenticated ? (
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
                <CardContent className="space-y-4">
                {savedAddresses.data && savedAddresses.data.length > 0 && !addingNewAddress ? (
                  <div className="space-y-3">
                    {savedAddresses.data.map((addr) => (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-friendly border p-4 text-sm transition-colors ${
                          selectedAddressId === addr.id ? 'border-joy-600 bg-joy-50/50' : ''
                        }`}
                      >
                        <input
                          type="radio"
                          name="saved-address"
                          className="mt-1"
                          checked={selectedAddressId === addr.id}
                          onChange={() => selectAddress(addr)}
                        />
                        <div>
                          <div className="mb-1 flex items-center gap-2">
                            <span className="font-medium">{addr.fullName}</span>
                            {addr.isDefault && <Badge variant="secondary">Default</Badge>}
                          </div>
                          <p className="text-muted-foreground">{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</p>
                          <p className="text-muted-foreground">{addr.city}, {addr.state} {addr.postalCode}</p>
                          <p className="text-muted-foreground">{addr.phone}</p>
                        </div>
                      </label>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={startNewAddress}
                    >
                      + Add a new address
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {savedAddresses.data && savedAddresses.data.length > 0 && (
                      <Button type="button" variant="ghost" size="sm" onClick={switchToSavedAddresses}>
                        ← Use a saved address
                      </Button>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2 space-y-2">
                        <Label>Full name</Label>
                        <Input {...form.register('shippingAddress.fullName')} />
                        {form.formState.errors.shippingAddress?.fullName && (
                          <p className="text-xs text-destructive">
                            {form.formState.errors.shippingAddress.fullName.message}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>Phone</Label>
                        <Input
                          type="tel"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={10}
                          autoComplete="tel"
                          placeholder="10-digit mobile number"
                          {...form.register('shippingAddress.phone')}
                        />
                        {form.formState.errors.shippingAddress?.phone && (
                          <p className="text-xs text-destructive">
                            {form.formState.errors.shippingAddress.phone.message}
                          </p>
                        )}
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
                        {form.formState.errors.shippingAddress?.postalCode ? (
                          <p className="text-xs text-destructive">
                            {form.formState.errors.shippingAddress.postalCode.message}
                          </p>
                        ) : (
                          // Always rendered: inserting this line on blur shifted the Continue
                          // button between mousedown and mouseup and swallowed the click.
                          <p className="min-h-4 text-xs text-muted-foreground" aria-live="polite">
                            {pinLoading ? 'Looking up PIN...' : ''}
                          </p>
                        )}
                      </div>
                      <div className="sm:col-span-2 space-y-2">
                        <Label>Address line 1</Label>
                        <Input {...form.register('shippingAddress.line1')} />
                        {form.formState.errors.shippingAddress?.line1 && (
                          <p className="text-xs text-destructive">
                            {form.formState.errors.shippingAddress.line1.message}
                          </p>
                        )}
                      </div>
                      <IndiaStateCityFields
                        state={form.watch('shippingAddress.state') ?? ''}
                        city={form.watch('shippingAddress.city') ?? ''}
                        onStateChange={(v) =>
                          form.setValue('shippingAddress.state', v, { shouldValidate: true, shouldDirty: true })
                        }
                        onCityChange={(v) =>
                          form.setValue('shippingAddress.city', v, { shouldValidate: true, shouldDirty: true })
                        }
                        stateError={form.formState.errors.shippingAddress?.state?.message}
                        cityError={form.formState.errors.shippingAddress?.city?.message}
                        stateId="checkout-state"
                        cityId="checkout-city"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={saveNewAddress}
                        onChange={(e) => setSaveNewAddress(e.target.checked)}
                      />
                      Save this address to my account
                    </label>
                  </div>
                )}
                </CardContent>
            </Card>
          )}
        {checkout.step === 'delivery' && (
          <Card>
            <CardHeader><CardTitle>Delivery</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-3 rounded-friendly border border-joy-600 bg-joy-50/50 p-4">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-joy-100 text-joy-700">
                  <Truck className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold">Standard delivery</p>
                    <p className="font-semibold text-joy-700">
                      {parseMoney(checkout.validation?.shippingAmount ?? '0') === 0
                        ? 'FREE'
                        : formatPrice(checkout.validation?.shippingAmount ?? '0')}
                    </p>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {deliveryWindow ? <>Arrives by <span className="font-medium text-foreground">{deliveryWindow}</span></> : 'Delivery date will be confirmed after availability is checked'}
                    {checkout.shippingAddress?.postalCode ? (
                      <> · to {checkout.shippingAddress.city ? `${checkout.shippingAddress.city}, ` : ''}{checkout.shippingAddress.postalCode}</>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Tracked and insured. You will get the tracking link by email and SMS.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => checkout.setStep('address')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Change address
              </button>
            </CardContent>
          </Card>
        )}
        {checkout.step === 'payment' && (
          <Card>
            <CardHeader><CardTitle>Payment method</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(
                [
                  {
                    id: 'online' as const,
                    icon: Smartphone,
                    title: 'Pay online',
                    detail: 'UPI, cards, net banking and wallets. Paid instantly and securely via Cashfree.',
                    hint: 'Recommended',
                  },
                  {
                    id: 'cod' as const,
                    icon: Banknote,
                    title: 'Cash on delivery',
                    detail: 'Pay in cash or by UPI to the courier when your order arrives.',
                    hint: null,
                  },
                ]
              ).map(({ id, icon: Icon, title, detail, hint }) => {
                const selected = checkout.paymentMethod === id;
                return (
                  <label
                    key={id}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-friendly border p-4 transition-colors',
                      selected ? 'border-joy-600 bg-joy-50/50' : 'border-border hover:border-muted-foreground/40',
                    )}
                  >
                    <input
                      type="radio"
                      name="payment"
                      className="mt-1 h-4 w-4 accent-joy-700"
                      checked={selected}
                      onChange={() => checkout.setPaymentMethod(id)}
                    />
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-joy-700" aria-hidden />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {title}
                        {hint ? <Badge variant="secondary" className="text-[11px]">{hint}</Badge> : null}
                      </span>
                      <span className="mt-0.5 block text-muted-foreground">{detail}</span>
                    </span>
                  </label>
                );
              })}
              <p className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" aria-hidden /> 256-bit encrypted checkout. We never store card details.
              </p>
            </CardContent>
          </Card>
        )}
        {checkout.step === 'review' && (
          <Card>
            <CardHeader><CardTitle>Review your order</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              {reviewCart ? <CheckoutReviewItems cart={reviewCart} /> : null}
              <dl className="divide-y divide-border/60 rounded-friendly border border-border/60">
                <div className="flex items-start gap-3 p-3">
                  <dt className="w-24 shrink-0 text-muted-foreground">Deliver to</dt>
                  <dd className="min-w-0 flex-1">
                    <span className="font-medium">{checkout.shippingAddress?.fullName}</span>
                    <span className="block text-muted-foreground">
                      {checkout.shippingAddress?.line1}
                      {checkout.shippingAddress?.line2 ? `, ${checkout.shippingAddress.line2}` : ''}, {checkout.shippingAddress?.city}, {checkout.shippingAddress?.state} {checkout.shippingAddress?.postalCode}
                    </span>
                    {deliveryWindow && <span className="block text-muted-foreground">Arrives by {deliveryWindow}</span>}
                  </dd>
                  <button type="button" onClick={() => checkout.setStep('address')} className="text-xs font-medium text-primary hover:underline">Change</button>
                </div>
                <div className="flex items-start gap-3 p-3">
                  <dt className="w-24 shrink-0 text-muted-foreground">Payment</dt>
                  <dd className="min-w-0 flex-1 font-medium">{checkout.paymentMethod === 'cod' ? 'Cash on delivery' : 'Pay online (UPI, cards, net banking)'}</dd>
                  <button type="button" onClick={() => checkout.setStep('payment')} className="text-xs font-medium text-primary hover:underline">Change</button>
                </div>
              </dl>
              <div className="space-y-2 pt-1">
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
        <div className="mt-6 hidden gap-3 sm:flex">
          {checkout.step !== 'address' && (
            <Button
              type="button"
              variant="outline"
              onClick={goBack}
            >
              Back
            </Button>
          )}
          <Button
            type="button"
            className="min-h-11 flex-1 bg-spark-500 hover:bg-spark-600"
            disabled={checkout.isValidating || checkout.isPlacing}
            aria-busy={checkout.isPlacing || checkout.isValidating}
            onClick={goNext}
          >
            {primaryLabel}
          </Button>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-sticky border-t border-border/60 bg-surface-snow/95 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 shadow-floating backdrop-blur-md sm:hidden">
          <div className="flex items-center gap-3">
            {checkout.step !== 'address' ? (
              <button
                type="button"
                onClick={goBack}
                className="h-12 shrink-0 rounded-button border border-border px-4 text-sm font-medium"
              >
                Back
              </button>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Total to pay</p>
              <p className="text-lg font-semibold leading-tight tabular-nums" aria-live="polite">{formatPrice(payableTotal)}</p>
            </div>
            <Button
              type="button"
              className="h-12 shrink-0 bg-spark-500 px-5 text-surface-ink hover:bg-spark-600"
              disabled={checkout.isValidating || checkout.isPlacing}
              aria-busy={checkout.isPlacing || checkout.isValidating}
              onClick={goNext}
            >
              {primaryLabel}
            </Button>
          </div>
        </div>
          </div>
        )}
        
      </div>
      <div className="lg:sticky lg:top-24 lg:self-start">
        <CheckoutOrderSummary
          cart={(checkout.validation?.cart ?? (buyNowVariantId ? buyNowPreview.data : undefined) ?? cart)!}
          validation={checkout.validation}
          loading={buyNowVariantId ? buyNowPreview.isLoading : false}
          onApplyCoupon={applyCheckoutCoupon}
          onRemoveCoupon={removeCheckoutCoupon}
          isApplyingCoupon={buyNowVariantId ? buyNowPreview.isFetching : isApplyingCoupon}
          couponRequestError={buyNowVariantId ? buyNowCouponError : couponRequestError}
          requiresAuth={!isAuthenticated}
          authLoading={isAuthLoading}
        />
      </div>
    </div>
  );
}
