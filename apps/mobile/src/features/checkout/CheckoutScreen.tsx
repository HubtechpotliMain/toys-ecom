import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppImage, Badge, Button, Card, Divider, ErrorState, Field, LoadingState, Pressable, Text, colors, radius, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useAuthStore } from '@/features/auth/store';
import { useAddresses, useFeatureFlag, useSaveAddress } from '@/features/account/hooks';
import { AddressForm, formatAddress } from '@/features/account/components/AddressForm';
import { useCheckoutStore } from './store';
import { useCheckoutValidation } from './hooks';
import type { CheckoutAddressPayload, CreateOrderInput } from './api';
import { usePayment } from '@/features/payments/usePayment';
import { PaymentResult } from '@/features/payments/PaymentResult';
import { formatMoney, parseMoney } from '@/core/utils/money';
import { useApplyCoupon, useRemoveCoupon } from '@/features/cart/hooks';
import { analytics } from '@/core/analytics/analytics';
import type { AddressEntity } from '@/core/api/types';

const TERMINAL_PHASES = new Set(['success', 'failedDefinitive', 'pendingUnresolved', 'closedByUser', 'alreadyPaid', 'error']);

/**
 * Checkout (docs §9). One screen, three sections: address → summary (server
 * re-priced on every change) → payment method. The Pay button is disabled
 * while any step is in flight and while the validation is stale, and the
 * order is created with the draft's idempotency key.
 *
 * Once an order row exists (payment interrupted, app killed, or "Complete
 * payment" from My Orders) the screen switches to "pay for this order":
 * inputs are locked because the order's address and totals are fixed on the
 * server; the shopper can pay, switch to COD, or start over.
 */
export const CheckoutScreen = memo(function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const draft = useCheckoutStore();
  const addresses = useAddresses();
  const saveAddress = useSaveAddress();
  // Same default as the API (flag missing ⇒ enabled); the API re-checks on confirm.
  const codEnabled = useFeatureFlag('cod_enabled', true);
  const [addingAddress, setAddingAddress] = useState(false);
  const [coupon, setCoupon] = useState('');
  const applyCoupon = useApplyCoupon();
  const removeCoupon = useRemoveCoupon();
  const payment = usePayment();

  useEffect(() => analytics.screen('checkout'), []);

  const isGuest = status !== 'authenticated';
  const pendingOrder = useMemo(
    () => (draft.orderId ? { id: draft.orderId, number: draft.orderNumber, total: draft.orderTotal, itemCount: draft.orderItemCount } : null),
    [draft.orderId, draft.orderNumber, draft.orderTotal, draft.orderItemCount],
  );

  // Resolve the shipping address: saved (signed-in) or typed (guest).
  const selectedAddress: AddressEntity | null = useMemo(() => {
    if (isGuest) return draft.guestAddress ? ({ ...draft.guestAddress, id: 'guest', isDefault: false } as AddressEntity) : null;
    const list = addresses.data ?? [];
    return list.find((a) => a.id === draft.addressId) ?? list.find((a) => a.isDefault) ?? list[0] ?? null;
  }, [addresses.data, draft.addressId, draft.guestAddress, isGuest]);

  const shippingPayload: CheckoutAddressPayload | null = useMemo(() => {
    if (!selectedAddress) return null;
    return {
      fullName: selectedAddress.fullName,
      phone: selectedAddress.phone,
      line1: selectedAddress.line1,
      line2: selectedAddress.line2 ?? undefined,
      city: selectedAddress.city,
      state: selectedAddress.state,
      postalCode: selectedAddress.postalCode,
      country: selectedAddress.country || 'IN',
      ...(isGuest && draft.guestPhone ? { phone: draft.guestPhone } : {}),
    };
  }, [draft.guestPhone, isGuest, selectedAddress]);

  const validation = useCheckoutValidation(
    shippingPayload && !pendingOrder
      ? {
          shippingAddress: shippingPayload,
          pincode: shippingPayload.postalCode,
          giftWrap: draft.giftWrap || undefined,
          paymentMethod: draft.paymentMethod,
          buyNowVariantId: draft.buyNow?.variantId,
          buyNowQuantity: draft.buyNow?.quantity,
        }
      : null,
  );
  const cart = validation.data?.cart;
  const total = pendingOrder ? pendingOrder.total : validation.data?.totalAmount;
  const codHandlingFee = cart?.totals?.codHandlingFee ?? null;

  // Re-entry with a saved order: one silent verify catches "paid meanwhile".
  useEffect(() => {
    if (pendingOrder && payment.state.phase === 'idle') void payment.checkExistingOrder(pendingOrder.id, pendingOrder.number, draft.guestPhone ?? undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrder?.id]);

  const buildOrder = useCallback((): CreateOrderInput => {
    if (!shippingPayload) throw new Error('Address required');
    return {
      idempotencyKey: draft.idempotencyKey,
      shippingAddress: shippingPayload,
      billingAddress: shippingPayload,
      pincode: shippingPayload.postalCode,
      giftWrap: draft.giftWrap || undefined,
      giftMessage: draft.giftMessage || undefined,
      notes: draft.notes || undefined,
      paymentMethod: draft.paymentMethod,
      guestPhone: isGuest ? (draft.guestPhone ?? undefined) : undefined,
      buyNowVariantId: draft.buyNow?.variantId,
      buyNowQuantity: draft.buyNow?.quantity,
    };
  }, [draft, isGuest, shippingPayload]);

  const guestPhone = isGuest ? (draft.guestPhone ?? undefined) : undefined;
  const canPay = pendingOrder
    ? !payment.busy
    : Boolean(shippingPayload && validation.data?.valid && !validation.isFetching && !payment.busy && (!isGuest || draft.guestPhone));

  const onPay = useCallback(() => {
    if (!canPay) return;
    if (pendingOrder) {
      void payment.start({ guestPhone, method: draft.paymentMethod, amount: parseMoney(pendingOrder.total) });
      return;
    }
    // Re-validate right before paying so a price/stock change never goes unseen.
    void validation.refetch().then((fresh) => {
      if (!fresh.data?.valid) {
        toast.error('Your cart changed. Please review the summary.');
        return;
      }
      if (total && fresh.data.totalAmount !== total) {
        toast.info('Prices were updated. Please review the total before paying.');
        return;
      }
      void payment.start({ buildOrder, guestPhone, method: draft.paymentMethod, amount: parseMoney(fresh.data.totalAmount) });
    });
  }, [buildOrder, canPay, draft.paymentMethod, guestPhone, payment, pendingOrder, total, validation]);

  // Terminal payment phases take over the screen.
  if (TERMINAL_PHASES.has(payment.state.phase)) {
    return <PaymentResult state={payment.state} onRetry={payment.retry} onPayAgain={onPay} guestPhone={draft.guestPhone} />;
  }

  const payLabel = draft.paymentMethod === 'cod' ? `Place order${total ? ` · ${formatMoney(total)}` : ''}` : `Pay${total ? ` ${formatMoney(total)}` : ''}`;

  const bottomBar = (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space[4], paddingBottom: insets.bottom + space[3], backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
      {payment.busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.brand} />
          <Text variant="bodySm" color={colors.textSecondary}>
            {payment.state.phase === 'creatingOrder' ? 'Placing your order…' : payment.state.phase === 'creatingSession' ? 'Opening secure payment…' : payment.state.phase === 'verifying' ? 'Confirming payment with your bank…' : 'Waiting for payment…'}
          </Text>
        </View>
      ) : null}
      <Button title={payLabel} size="lg" fullWidth onPress={onPay} disabled={!canPay} loading={payment.busy} accessibilityHint={draft.paymentMethod === 'cod' ? 'Confirms a cash on delivery order' : 'Opens the secure payment screen'} />
      <Text variant="tiny" color={colors.textMuted} align="center" style={{ marginTop: space[2] }}>
        Payments are processed by Cashfree. Khilona Junction never sees your card or UPI details.
      </Text>
    </View>
  );

  const paymentMethods = (
    <View style={{ gap: space[2] }}>
      <Text variant="headingSm" accessibilityRole="header">
        Payment
      </Text>
      <MethodOption selected={draft.paymentMethod === 'online'} title="Pay online" subtitle="UPI, cards, net banking, wallets · secured by Cashfree" accessibilityLabel="Pay online with UPI, cards, net banking or wallets" onPress={() => draft.update({ paymentMethod: 'online' })} />
      {codEnabled ? <MethodOption selected={draft.paymentMethod === 'cod'} title="Cash on delivery" subtitle={`Pay when your order arrives at your doorstep${codHandlingFee ? ` · +${formatMoney(codHandlingFee)}` : ''}`} accessibilityLabel="Cash on delivery" onPress={() => draft.update({ paymentMethod: 'cod' })} /> : null}
    </View>
  );

  // ── Pay-for-existing-order mode ───────────────────────────────────────────
  if (pendingOrder) {
    return (
      <Screen>
        <Header title="Complete payment" subtitle={pendingOrder.number ? `Order #${pendingOrder.number}` : undefined} />
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: 160 + insets.bottom }}>
          <Card style={{ gap: space[2], backgroundColor: colors.warnSoft, borderColor: colors.warning[200] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Ionicons name="time-outline" size={20} color={colors.warn} />
              <Text variant="headingSm" style={{ flex: 1 }}>
                Your order is waiting for payment
              </Text>
            </View>
            <Text variant="bodySm" color={colors.textSecondary}>
              {"Items, delivery address and price were saved when you placed it. Nothing has been charged yet."}
            </Text>
            <Divider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel={`Order total ${pendingOrder.total ? formatMoney(pendingOrder.total) : 'unknown'}`}>
              <Text variant="bodySm" color={colors.textSecondary}>
                {pendingOrder.itemCount ? `${pendingOrder.itemCount} ${pendingOrder.itemCount === 1 ? 'item' : 'items'}` : 'Order total'}
              </Text>
              <Text variant="headingSm">{pendingOrder.total ? formatMoney(pendingOrder.total) : '—'}</Text>
            </View>
          </Card>
          {paymentMethods}
          <Button
            title="Change address or items instead"
            variant="ghost"
            fullWidth
            onPress={() => {
              draft.abandonOrder();
              router.replace('/(tabs)/cart');
            }}
            accessibilityHint="Starts a new checkout from your cart. The unpaid order is left as is."
          />
        </ScrollView>
        {bottomBar}
      </Screen>
    );
  }

  // ── Address capture ───────────────────────────────────────────────────────
  if (addingAddress || (isGuest && !draft.guestAddress)) {
    return (
      <Screen>
        <Header title={isGuest ? 'Delivery details' : 'New address'} left={addingAddress ? <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => setAddingAddress(false)} style={{ padding: space[3] }}><Ionicons name="close" size={24} color={colors.text} /></Pressable> : undefined} />
        {isGuest ? (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Sign in for a faster checkout" onPress={() => router.push('/auth/login')}>
              <Text variant="bodySm" color={colors.brandDark} weight="semibold">
                Have an account? Sign in to use a saved address →
              </Text>
            </Pressable>
          </View>
        ) : null}
        <AddressForm
          initial={isGuest ? draft.guestAddress : null}
          initialEmail={isGuest ? (draft.guestPhone ?? draft.guestAddress?.email ?? '') : ''}
          requireEmail={isGuest}
          showDefaultToggle={!isGuest}
          submitLabel="Deliver here"
          busy={saveAddress.isPending}
          onSubmit={(values) => {
            if (isGuest) {
              const { email, isDefault: _d, ...addr } = values;
              draft.update({ guestAddress: { ...addr, line2: addr.line2 ?? null, country: 'IN', email: email ?? '' }, guestPhone: email ?? null });
            } else {
              saveAddress.mutate({ input: values }, { onSuccess: (a) => { draft.update({ addressId: a.id }); setAddingAddress(false); } });
            }
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Checkout" subtitle={draft.buyNow ? 'Buy now' : undefined} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: 160 + insets.bottom }} keyboardShouldPersistTaps="handled">
        {/* Address */}
        <View style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headingSm" accessibilityRole="header">
              Deliver to
            </Text>
            <Button title={isGuest ? 'Change' : 'Add new'} size="sm" variant="ghost" onPress={() => setAddingAddress(true)} />
          </View>
          {!isGuest && addresses.isLoading ? (
            <LoadingState compact label="Loading addresses…" />
          ) : !isGuest && addresses.isError ? (
            <ErrorState error={addresses.error} onRetry={() => void addresses.refetch()} compact />
          ) : !isGuest && !(addresses.data ?? []).length ? (
            <Card style={{ gap: space[2] }}>
              <Text variant="bodySm" color={colors.textSecondary}>
                No saved address yet.
              </Text>
              <Button title="Add address" onPress={() => setAddingAddress(true)} />
            </Card>
          ) : (
            (isGuest ? [selectedAddress!] : (addresses.data ?? [])).map((a) => {
              const selected = a.id === selectedAddress?.id;
              return (
                <Pressable key={a.id} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${a.fullName}, ${formatAddress(a)}`} onPress={() => draft.update({ addressId: a.id })} disabled={isGuest}>
                  <Card style={{ borderColor: selected ? colors.brand : colors.border, borderWidth: selected ? 2 : 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? colors.brand : colors.textMuted} />
                      <Text variant="bodySm" weight="semibold" style={{ flex: 1 }}>
                        {a.fullName}
                      </Text>
                      {a.isDefault ? <Badge label="Default" tone="brand" /> : null}
                    </View>
                    <Text variant="bodySm" color={colors.textSecondary} style={{ paddingLeft: 28 }}>
                      {formatAddress(a)} · {a.phone}
                    </Text>
                    {isGuest && draft.guestPhone ? (
                      <Text variant="tiny" color={colors.textMuted} style={{ paddingLeft: 28 }}>
                        Updates to {draft.guestPhone}
                      </Text>
                    ) : null}
                  </Card>
                </Pressable>
              );
            })
          )}
          {validation.data?.estimatedDeliveryDays ? (
            <Text variant="bodySm" color={colors.ok}>
              <Ionicons name="bicycle-outline" size={14} /> Estimated delivery in {validation.data.estimatedDeliveryDays} days
            </Text>
          ) : null}
        </View>

        {/* Items + coupon */}
        <View style={{ gap: space[2] }}>
          <Text variant="headingSm" accessibilityRole="header">
            Order summary
          </Text>
          {validation.isLoading && !cart ? (
            <LoadingState compact label="Checking prices and stock…" />
          ) : validation.isError && !cart ? (
            <ErrorState error={validation.error} onRetry={() => void validation.refetch()} compact />
          ) : cart ? (
            <Card padded={false} style={{ paddingHorizontal: space[4] }}>
              {cart.items.map((item, i) => (
                <View key={item.id}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', gap: space[3], paddingVertical: space[3], alignItems: 'center' }}>
                    <AppImage kind="card" thumbnail={item.product.thumbnail} url={item.product.thumbnailUrl} width={48} radius={radius.md} recyclingKey={item.product.id} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodySm" weight="medium" numberOfLines={2}>
                        {item.product.name}
                      </Text>
                      <Text variant="tiny" color={item.product.inventory.inStock ? colors.textMuted : colors.error}>
                        Qty {item.quantity}
                        {!item.product.inventory.inStock ? ' · Out of stock' : ''}
                      </Text>
                    </View>
                    <Text variant="bodySm" weight="semibold">
                      {formatMoney(item.lineTotal)}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}
          {validation.data && !validation.data.valid ? (
            <Text variant="bodySm" color={colors.error} accessibilityLiveRegion="polite">
              Some items are unavailable at the moment. Please update your cart to continue.
            </Text>
          ) : null}

          {!draft.buyNow ? (
            cart?.appliedCoupon ? (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.okSoft, borderColor: colors.success[200] }}>
                <Ionicons name="pricetag" size={16} color={colors.ok} />
                <Text variant="bodySm" weight="semibold" style={{ flex: 1 }}>
                  {cart.appliedCoupon.code} — saving {formatMoney(cart.appliedCoupon.discount)}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove coupon" onPress={() => removeCoupon.mutate(undefined as never, { onSuccess: () => void validation.refetch() })}>
                  <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
                </Pressable>
              </Card>
            ) : (
              <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start' }}>
                <Field containerStyle={{ flex: 1 }} value={coupon} onChangeText={(t) => setCoupon(t.toUpperCase())} placeholder="Coupon code" autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Coupon code" returnKeyType="done" onSubmitEditing={() => coupon.trim() && applyCoupon.mutate({ code: coupon.trim() }, { onSuccess: () => void validation.refetch() })} />
                <Button title="Apply" variant="outline" onPress={() => applyCoupon.mutate({ code: coupon.trim() }, { onSuccess: () => void validation.refetch() })} disabled={!coupon.trim()} loading={applyCoupon.isPending} style={{ height: 48 }} />
              </View>
            )
          ) : null}
        </View>

        {/* Gift */}
        <Card style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="bodyMd">Gift wrap {cart?.totals?.giftWrap && parseMoney(cart.totals.giftWrap) > 0 ? `(${formatMoney(cart.totals.giftWrap)})` : ''}</Text>
            <Switch value={draft.giftWrap} onValueChange={(v) => draft.update({ giftWrap: v })} trackColor={{ true: colors.brand }} accessibilityLabel="Gift wrap" />
          </View>
          {draft.giftWrap ? <Field label="Gift message (optional)" value={draft.giftMessage} onChangeText={(t) => draft.update({ giftMessage: t.slice(0, 500) })} multiline placeholder="Happy birthday, Aarav!" /> : null}
        </Card>

        {paymentMethods}

        {/* Totals */}
        {validation.data ? (
          <Card style={{ gap: space[2] }}>
            {[
              ['Items', formatMoney(cart?.totals?.subtotal ?? cart?.subtotal)],
              ...(parseMoney(validation.data.discountAmount) > 0 ? [['Discount', `−${formatMoney(validation.data.discountAmount)}`]] : []),
              ['Delivery', parseMoney(validation.data.shippingAmount) === 0 ? 'Free' : formatMoney(validation.data.shippingAmount)],
              ...(parseMoney(validation.data.codFee ?? '0') > 0 ? [['Payment handling fee', formatMoney(validation.data.codFee)]] : []),
              ['GST', formatMoney(validation.data.taxAmount)],
            ].map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel={`${k} ${v}`}>
                <Text variant="bodySm" color={colors.textSecondary}>
                  {k}
                </Text>
                <Text variant="bodySm">{v}</Text>
              </View>
            ))}
            <Divider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel={`Total ${formatMoney(validation.data.totalAmount)}`}>
              <Text variant="headingSm">Total</Text>
              <Text variant="headingSm">{formatMoney(validation.data.totalAmount)}</Text>
            </View>
          </Card>
        ) : null}
      </ScrollView>
      {bottomBar}
    </Screen>
  );
});

const MethodOption = memo(function MethodOption({ selected, title, subtitle, accessibilityLabel, onPress }: { selected: boolean; title: string; subtitle?: string; accessibilityLabel: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={accessibilityLabel} onPress={onPress}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], borderColor: selected ? colors.brand : colors.border, borderWidth: selected ? 2 : 1 }}>
        <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={colors.brand} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyMd" weight="semibold">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="tiny" color={colors.textMuted}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
});
