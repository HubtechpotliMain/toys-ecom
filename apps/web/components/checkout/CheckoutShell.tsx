'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { addressSchema, type Address, type Cart, type CheckoutStep } from '@repo/types';
import { z } from 'zod';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useCart } from '@/hooks/use-cart';
import { useCheckout } from '@/hooks/use-checkout';
import { trackAddPaymentInfo, trackBeginCheckout, type TrackItem } from '@/lib/analytics/events';
import { trackFirstParty } from '@/lib/analytics/first-party';
import { checkoutApi, cartApi, accountApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { CheckoutProgress } from './CheckoutProgress';
import { CheckoutOrderSummary } from './CheckoutOrderSummary';
import { Section, STEP_HEADING_ID } from './CheckoutUI';
import { CheckoutAddressStep } from './CheckoutAddressStep';
import { CheckoutActionBar } from './CheckoutActionBar';
import { CheckoutDeliveryStep } from './CheckoutDeliveryStep';
import { CheckoutReviewStep } from './CheckoutReviewStep';
import { useAuth } from '@/hooks/use-auth';
import { useSearchParams } from 'next/navigation';
import { CheckoutAuthInline } from './CheckoutAuthInline';
import { PaymentWindowClosedError } from '@/lib/cashfree-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { ShoppingBag, Lock, Loader2, ShieldCheck } from 'lucide-react';
import { CheckoutPaymentMethods } from './CheckoutPaymentMethods';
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

/**
 * Analytics items for a cart: slug ids, the same convention as the Merchant
 * feed. Tolerates partial lines — analytics must never be able to throw inside
 * a checkout render.
 */
function basketItems(basket: Pick<Cart, 'items'>): TrackItem[] {
  return (basket.items ?? []).flatMap((i) =>
    i?.product?.slug
      ? [{
          id: i.product.slug,
          name: i.product.name,
          price: i.product.pricing?.sellingPrice ?? 0,
          quantity: i.quantity,
          brand: i.brandName,
        }]
      : [],
  );
}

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

  useEffect(() => {
    if (isAuthenticated && checkout.step === 'address') {
      // Address selection will be handled by the saved addresses effect
    }
  }, [isAuthenticated, checkout.step, checkout]);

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

  // begin_checkout / InitiateCheckout, once per checkout visit. For Buy Now the
  // basket is the previewed item, not the shopper's saved cart.
  const [initiateTracked, setInitiateTracked] = useState(false);
  const checkoutBasket = buyNowVariantId ? buyNowPreview.data : cart;
  useEffect(() => {
    if (initiateTracked || !checkoutBasket || checkoutBasket.items.length === 0) return;
    trackBeginCheckout(basketItems(checkoutBasket), checkoutBasket.totals?.grandTotal ?? checkoutBasket.subtotal);
    // First-party funnel step (no consent-gated pixel involved): the visit reached checkout.
    trackFirstParty('checkout.started', { surface: 'checkout', count: checkoutBasket.items.length });
    setInitiateTracked(true);
  }, [checkoutBasket, initiateTracked]);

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
      try {
        // Re-price for the chosen method: the server adds the COD handling fee
        // for COD and removes it for prepaid, and the review total, the Pay
        // button amount and the summary all read that response.
        const priced = await checkout.validateCheckout();
        if (priced?.cart) {
          trackAddPaymentInfo(checkout.paymentMethod, basketItems(priced.cart), priced.totalAmount);
        }
        checkout.setStep('review');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not update your order total');
      }
      return;
    }
    if (checkout.step === 'review') {
      try {
        // Purchase is reported from the server's order, stashed by
        // completeCheckout and released only once the server confirms it.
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
  // The server's policy figure, so the option label always matches what the
  // review step will then add.
  const codHandlingFee = reviewCart?.totals?.codHandlingFee ?? null;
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
        ? checkout.paymentMethod === 'cod'
          ? 'Placing your order…'
          : 'Processing payment…'
        : checkout.paymentMethod === 'cod'
          ? 'Place COD order'
          : `Pay ${formatPrice(payableTotal)} securely`
      : checkout.isValidating
        ? 'Checking…'
        : 'Continue';

  /**
   * Leading glyph on the CTA. Purely decorative: the label already carries the
   * meaning, and the button's behaviour is unchanged.
   *
   * A spinner while placing is the point — the previous button only swapped its
   * text, so on a slow connection it looked inert and invited a second tap.
   */
  const PrimaryIcon =
    checkout.step !== 'review'
      ? null
      : checkout.isPlacing || checkout.isValidating
        ? Loader2
        : checkout.paymentMethod === 'cod'
          ? ShoppingBag
          : Lock;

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


  /**
   * On the review step the primary button already states the amount, so the
   * separate total block would print it twice and, at 360px, push the row into
   * a horizontal overflow. COD keeps the block: "Place COD order" names no
   * figure, and the shopper must still see what the courier will collect.
   */
  const ctaStatesTotal = checkout.step === 'review' && checkout.paymentMethod !== 'cod';

  const savedList = savedAddresses.data;
  const usingAddressBook = !!savedList && savedList.length > 0 && !addingNewAddress;

  return (
    <div className="grid gap-5 sm:gap-6 lg:grid-cols-5 lg:gap-8">
      <div className="lg:col-span-3">
        {isAuthLoading ? (
          <div className="-mx-4 flex items-center justify-center gap-2 border-y border-border/70 bg-surface-snow px-4 py-12 text-[14px] text-surface-ink-muted sm:mx-0 sm:rounded-friendly sm:border">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Checking your session…
          </div>
        ) : !isAuthenticated ? (
          <CheckoutAuthInline onAuthenticated={() => checkout.setStep('address')} />
        ) : (
          <div className="space-y-5">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-forest-600">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
                Signed in securely
              </p>
              <CheckoutProgress current={checkout.step} />
            </div>

            {checkout.step === 'address' && (
              <CheckoutAddressStep
                form={form}
                savedAddresses={savedAddresses.data}
                addingNewAddress={addingNewAddress}
                selectedAddressId={selectedAddressId}
                onSelectAddress={selectAddress}
                onStartNewAddress={startNewAddress}
                onUseSavedAddresses={switchToSavedAddresses}
                saveNewAddress={saveNewAddress}
                onSaveNewAddressChange={setSaveNewAddress}
                pinLoading={pinLoading}
                onPinBlur={lookupPin}
              />
            )}

            {checkout.step === 'delivery' && (
              <CheckoutDeliveryStep
                shippingAmount={checkout.validation?.shippingAmount}
                deliveryWindow={deliveryWindow}
                city={checkout.shippingAddress?.city}
                postalCode={checkout.shippingAddress?.postalCode}
                onChangeAddress={() => checkout.setStep('address')}
              />
            )}

            {checkout.step === 'payment' && (
              <Section labelledBy={STEP_HEADING_ID} flush>
                {/* Presentation only — the same setter, the same two values. */}
                <CheckoutPaymentMethods
                  value={checkout.paymentMethod}
                  onChange={(id) => {
                    if (id === checkout.paymentMethod) return;
                    checkout.setPaymentMethod(id);
                    // Re-price straight away so the summary adds (COD) or drops
                    // (online) the payment handling fee the moment the shopper
                    // chooses. Best effort: Continue re-validates before review.
                    checkout.validateCheckout({ paymentMethod: id }).catch(() => {});
                  }}
                  codFee={codHandlingFee ? formatPrice(codHandlingFee) : null}
                />
              </Section>
            )}

            {checkout.step === 'review' && (
              <CheckoutReviewStep
                cart={reviewCart}
                address={checkout.shippingAddress}
                deliveryWindow={deliveryWindow}
                paymentMethod={checkout.paymentMethod}
                giftMessage={checkout.giftMessage}
                onGiftMessageChange={(giftMessage) => checkout.setGiftOptions({ giftMessage })}
                onEditAddress={() => checkout.setStep('address')}
                onEditPayment={() => checkout.setStep('payment')}
              />
            )}

            {error && (
              <p
                className="flex items-start gap-2 rounded-friendly border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-[14px] leading-snug text-destructive"
                role="alert"
              >
                {error}
              </p>
            )}

            <CheckoutActionBar
              label={primaryLabel}
              icon={PrimaryIcon}
              busy={checkout.isValidating || checkout.isPlacing}
              showBack={checkout.step !== 'address'}
              onBack={goBack}
              onNext={goNext}
              total={payableTotal}
              labelStatesTotal={ctaStatesTotal}
              showChevron={checkout.step !== 'review' && !checkout.isValidating}
            />
          </div>
        )}
      </div>

      <aside className="lg:col-span-2 lg:sticky lg:top-24 lg:self-start">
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
      </aside>
    </div>
  );
}
