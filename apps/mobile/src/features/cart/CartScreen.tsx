import { memo, useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { Cart, CartItem, SavedCartItem } from '@repo/types';
import { AppImage, Badge, Button, Card, Divider, EmptyState, ErrorState, Field, LineSkeleton, Price, Pressable, QuantitySelector, Text, colors, radius, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useApplyCoupon, useCart, useRemoveCartItem, useRemoveCoupon, useRemoveSaved, useRestoreSaved, useSaveForLater, useUpdateCartItem } from './hooks';
import { formatMoney, parseMoney } from '@/core/utils/money';
import { useCheckoutStore } from '@/features/checkout/store';
import { analytics } from '@/core/analytics/analytics';

const THUMB = 84;

const Line = memo(function Line({ item, busyId, onQty, onRemove, onSave }: { item: CartItem; busyId: string | null; onQty: (id: string, q: number) => void; onRemove: (id: string, variantId: string) => void; onSave: (id: string) => void }) {
  const p = item.product;
  const attrs = Object.values(p.attributes ?? {}).filter(Boolean).join(' · ');
  const out = !p.inventory.inStock;
  return (
    <View style={{ flexDirection: 'row', gap: space[3], paddingVertical: space[3] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${p.name}`} onPress={() => router.push({ pathname: '/products/[slug]', params: { slug: p.slug } })}>
        <AppImage kind="card" thumbnail={p.thumbnail} url={p.thumbnailUrl} width={THUMB} radius={radius.md} recyclingKey={p.id} />
      </Pressable>
      <View style={{ flex: 1, gap: space[1] }}>
        <Text variant="productName" numberOfLines={2}>
          {p.name}
        </Text>
        {attrs ? (
          <Text variant="tiny" color={colors.textMuted}>
            {attrs}
          </Text>
        ) : null}
        <Price sellingPrice={p.pricing.sellingPrice} compareAtPrice={p.pricing.compareAtPrice} size="sm" />
        {out ? <Badge label="Out of stock" tone="danger" /> : item.lowStock ? <Badge label={`Only ${p.inventory.quantity} left`} tone="warning" /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[1] }}>
          <QuantitySelector value={item.quantity} min={1} max={Math.max(1, item.maxQuantity)} onChange={(q) => onQty(item.id, q)} busy={busyId === item.id} size="sm" label={p.name} />
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Save ${p.name} for later`} onPress={() => onSave(item.id)}>
              <Ionicons name="bookmark-outline" size={20} color={colors.textSecondary} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.name} from cart`} onPress={() => onRemove(item.id, p.variantId)}>
              <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
});

const Totals = memo(function Totals({ cart }: { cart: Cart }) {
  const t = cart.totals;
  if (!t) return null;
  const rows: [string, string, string?][] = [
    ['Subtotal', formatMoney(t.subtotal)],
    ...(parseMoney(t.couponDiscount) > 0 ? ([['Coupon discount', `−${formatMoney(t.couponDiscount)}`, colors.ok]] as [string, string, string?][]) : []),
    ['Shipping', parseMoney(t.shipping) === 0 ? 'Free' : formatMoney(t.shipping)],
    ['Tax (GST)', formatMoney(t.tax)],
  ];
  return (
    <Card style={{ gap: space[2] }}>
      {rows.map(([label, value, color]) => (
        <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel={`${label} ${value}`}>
          <Text variant="bodySm" color={colors.textSecondary}>
            {label}
          </Text>
          <Text variant="bodySm" color={color ?? colors.text} weight="medium">
            {value}
          </Text>
        </View>
      ))}
      <Divider />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel={`Total ${formatMoney(t.grandTotal)}`}>
        <Text variant="headingSm">Total</Text>
        <Text variant="headingSm">{formatMoney(t.grandTotal)}</Text>
      </View>
    </Card>
  );
});

export const CartScreen = memo(function CartScreen() {
  const insets = useSafeAreaInsets();
  const cartQuery = useCart();
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const save = useSaveForLater();
  const restore = useRestoreSaved();
  const removeSaved = useRemoveSaved();
  const applyCoupon = useApplyCoupon();
  const removeCoupon = useRemoveCoupon();
  const [coupon, setCoupon] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const resetCheckout = useCheckoutStore((s) => s.reset);

  useEffect(() => analytics.screen('cart'), []);

  const onQty = useCallback(
    (id: string, q: number) => {
      setBusyId(id);
      update.mutate({ itemId: id, quantity: q }, { onSettled: () => setBusyId(null) });
    },
    [update],
  );
  const onRemove = useCallback((id: string, variantId: string) => remove.mutate({ itemId: id, variantId }), [remove]);
  const onSave = useCallback((id: string) => save.mutate({ itemId: id }), [save]);

  const cart = cartQuery.data;
  const items = cart?.items ?? [];
  const saved = cart?.savedItems ?? [];
  const hasOutOfStock = items.some((i) => !i.product.inventory.inStock);

  const checkout = () => {
    resetCheckout();
    router.push('/checkout');
  };

  return (
    <Screen>
      <Header title="Cart" subtitle={cart?.itemCount ? `${cart.itemCount} items` : undefined} back={false} />
      {cartQuery.isLoading ? (
        <View style={{ padding: space[4] }}>
          <LineSkeleton lines={6} />
        </View>
      ) : cartQuery.isError && !cart ? (
        <ErrorState error={cartQuery.error} onRetry={() => void cartQuery.refetch()} />
      ) : items.length === 0 ? (
        <>
          <EmptyState title="Your cart is empty" message="Add a few toys and they'll show up here." icon="cart-outline" action={{ label: 'Start shopping', onPress: () => router.push('/(tabs)') }} />
          {saved.length ? <SavedList saved={saved} onRestore={(id) => restore.mutate({ savedId: id })} onRemove={(id) => removeSaved.mutate({ savedId: id })} /> : null}
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: 140 + insets.bottom }} keyboardShouldPersistTaps="handled">
            <Card padded={false} style={{ paddingHorizontal: space[4] }}>
              {items.map((item, i) => (
                <View key={item.id}>
                  {i > 0 ? <Divider /> : null}
                  <Line item={item} busyId={busyId} onQty={onQty} onRemove={onRemove} onSave={onSave} />
                </View>
              ))}
            </Card>

            <View style={{ marginTop: space[4], gap: space[2] }}>
              <Text variant="label" color={colors.textSecondary}>
                COUPON
              </Text>
              {cart?.appliedCoupon ? (
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: colors.okSoft, borderColor: colors.success[200] }}>
                  <Ionicons name="pricetag" size={18} color={colors.ok} />
                  <Text variant="bodySm" weight="semibold" style={{ flex: 1 }}>
                    {cart.appliedCoupon.code} applied — you save {formatMoney(cart.appliedCoupon.discount)}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove coupon" onPress={() => removeCoupon.mutate(undefined as never)}>
                    <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
                  </Pressable>
                </Card>
              ) : (
                <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start' }}>
                  <Field containerStyle={{ flex: 1 }} value={coupon} onChangeText={(t) => setCoupon(t.toUpperCase())} placeholder="Enter coupon code" autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Coupon code" returnKeyType="done" onSubmitEditing={() => coupon && applyCoupon.mutate({ code: coupon })} />
                  <Button title="Apply" variant="outline" onPress={() => applyCoupon.mutate({ code: coupon })} disabled={!coupon.trim()} loading={applyCoupon.isPending} style={{ height: 48 }} />
                </View>
              )}
              {cart?.totals?.couponError ? (
                <Text variant="bodySm" color={colors.warn}>
                  {String(cart.totals.couponError)}
                </Text>
              ) : null}
            </View>

            <View style={{ marginTop: space[4] }}>{cart ? <Totals cart={cart} /> : null}</View>
            {saved.length ? <SavedList saved={saved} onRestore={(id) => restore.mutate({ savedId: id })} onRemove={(id) => removeSaved.mutate({ savedId: id })} /> : null}
          </ScrollView>

          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space[4], paddingBottom: insets.bottom + space[3], backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, gap: space[2] }}>
            {hasOutOfStock ? (
              <Text variant="bodySm" color={colors.error} accessibilityLiveRegion="polite">
                Remove out-of-stock items to continue.
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View style={{ flex: 1 }}>
                <Text variant="tiny" color={colors.textMuted}>
                  Total
                </Text>
                <Text variant="headingMd">{formatMoney(cart?.totals?.grandTotal ?? cart?.subtotal)}</Text>
              </View>
              <Button title="Checkout" size="lg" onPress={checkout} disabled={hasOutOfStock || cartQuery.isFetching} style={{ flex: 1.2 }} accessibilityHint="Continue to address and payment" />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
});

const SavedList = memo(function SavedList({ saved, onRestore, onRemove }: { saved: SavedCartItem[]; onRestore: (id: string) => void; onRemove: (id: string) => void }) {
  return (
    <View style={{ marginTop: space[6], paddingHorizontal: space[4], gap: space[2] }}>
      <Text variant="headingSm" accessibilityRole="header">
        Saved for later ({saved.length})
      </Text>
      {saved.map((s) => (
        <Card key={s.id} style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
          <AppImage kind="card" thumbnail={s.product.thumbnail} url={s.product.thumbnailUrl} width={56} radius={radius.md} recyclingKey={s.product.id} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodySm" weight="semibold" numberOfLines={2}>
              {s.product.name}
            </Text>
            <Price sellingPrice={s.product.pricing.sellingPrice} compareAtPrice={s.product.pricing.compareAtPrice} size="sm" showDiscount={false} />
          </View>
          <Button title="Move to cart" size="sm" variant="outline" onPress={() => onRestore(s.id)} disabled={!s.product.inventory.inStock} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${s.product.name}`} onPress={() => onRemove(s.id)}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </Card>
      ))}
    </View>
  );
});
