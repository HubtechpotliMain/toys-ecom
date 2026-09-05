import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { AppImage, Badge, Button, Card, Divider, ErrorState, LineSkeleton, Pressable, Text, colors, radius, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCancelOrder, useOrder, useReorder } from '@/features/orders/hooks';
import { ordersApi } from '@/features/orders/api';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { useCheckoutStore } from '@/features/checkout/store';
import { formatAddress } from '@/features/account/components/AddressForm';
import { formatDateTime, statusLabel } from '@/core/utils/format';
import { formatMoney, parseMoney } from '@/core/utils/money';
import { errorMessage } from '@/core/api/errors';
import { logger } from '@/core/observability/logger';
import { arrayBufferToBase64 } from '@/core/utils/base64';

const STEPS = ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'];

export default function OrderDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = String(id ?? '');
  const auth = useAuthStore((s) => s.status);
  const order = useOrder(orderId);
  const cancel = useCancelOrder(orderId);
  const reorder = useReorder();
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const checkout = useCheckoutStore();

  useEffect(() => {
    if (order.data) logger.breadcrumb('orders', 'detail.view', { orderId, status: order.data.status });
  }, [order.data, orderId]);

  if (auth !== 'authenticated') return <RequireAuth title="Sign in to see this order" />;

  const o = order.data;

  const shareInvoice = async () => {
    setInvoiceBusy(true);
    try {
      const bytes = await ordersApi.invoicePdf(orderId);
      const path = `${FileSystem.cacheDirectory}invoice-${o?.orderNumber ?? orderId}.pdf`;
      const b64 = arrayBufferToBase64(bytes);
      await FileSystem.writeAsStringAsync(path, b64, { encoding: FileSystem.EncodingType.Base64 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'application/pdf', dialogTitle: 'Invoice' });
      else toast.info('Invoice saved to app storage.');
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't download the invoice."));
    } finally {
      setInvoiceBusy(false);
    }
  };

  const payNow = () => {
    if (!o) return;
    checkout.reset();
    checkout.markOrderCreated(o.id, o.orderNumber, { total: o.totalAmount, itemCount: o.items.length });
    router.push('/checkout');
  };

  const confirmCancel = () =>
    Alert.alert('Cancel this order?', o?.paymentStatus === 'captured' ? 'Your payment will be refunded to the original method within 5–7 working days.' : 'This cannot be undone.', [
      { text: 'Keep order', style: 'cancel' },
      { text: 'Cancel order', style: 'destructive', onPress: () => cancel.mutate(undefined) },
    ]);

  const stepIndex = o ? STEPS.indexOf(o.status) : -1;

  return (
    <Screen>
      <Header title={o ? `#${o.orderNumber}` : 'Order'} />
      {order.isLoading ? (
        <View style={{ padding: space[4] }}>
          <LineSkeleton lines={10} />
        </View>
      ) : order.isError || !o ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
          <Card style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="headingSm">{statusLabel(o.status)}</Text>
              <Badge label={o.paymentStatus === 'captured' ? 'Paid' : o.paymentMethod === 'cod' ? 'Cash on delivery' : statusLabel(o.paymentStatus)} tone={o.paymentStatus === 'captured' ? 'success' : o.paymentStatus === 'failed' ? 'danger' : 'warning'} />
            </View>
            <Text variant="tiny" color={colors.textMuted}>
              Placed {formatDateTime(o.createdAt)}
            </Text>
            {stepIndex >= 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`Progress: ${statusLabel(o.status)}, step ${stepIndex + 1} of ${STEPS.length}`}>
                {STEPS.map((s, i) => (
                  <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= stepIndex ? colors.ok : colors.border }} />
                ))}
              </View>
            ) : null}
            {o.status === 'pending' && o.paymentStatus === 'pending' && o.paymentMethod !== 'cod' ? (
              <View style={{ gap: space[2] }}>
                <Text variant="bodySm" color={colors.warn} accessibilityLiveRegion="polite">
                  {"We're waiting for your payment. If you just paid, this updates automatically."}
                </Text>
                <Button title="Complete payment" onPress={payNow} />
              </View>
            ) : null}
            {o.shipment?.awbCode ? (
              <View style={{ gap: space[1] }}>
                <Divider />
                <Text variant="bodySm" weight="semibold">
                  {o.shipment.courierName ?? 'Courier'} · AWB {o.shipment.awbCode}
                </Text>
                {o.shipment.estimatedDelivery ? (
                  <Text variant="bodySm" color={colors.textSecondary}>
                    Expected by {o.shipment.estimatedDelivery}
                  </Text>
                ) : null}
                {o.shipment.trackingUrl ? <Button title="Track shipment" size="sm" variant="outline" icon={<Ionicons name="open-outline" size={16} color={colors.text} />} onPress={() => void Linking.openURL(o.shipment!.trackingUrl!)} /> : null}
              </View>
            ) : null}
          </Card>

          <View style={{ gap: space[2] }}>
            <Text variant="headingSm" accessibilityRole="header">
              Items
            </Text>
            <Card padded={false} style={{ paddingHorizontal: space[4] }}>
              {o.items.map((item, i) => (
                <View key={item.id}>
                  {i > 0 ? <Divider /> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={`${item.productName}, quantity ${item.quantity}`} disabled={!item.productSlug} onPress={() => item.productSlug && router.push({ pathname: '/products/[slug]', params: { slug: item.productSlug } })} style={{ flexDirection: 'row', gap: space[3], paddingVertical: space[3], alignItems: 'center' }}>
                    <AppImage kind="raw" url={item.imageUrl} width={56} radius={radius.md} recyclingKey={item.id} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodySm" weight="medium" numberOfLines={2}>
                        {item.productName}
                      </Text>
                      <Text variant="tiny" color={colors.textMuted}>
                        {Object.values(item.variantAttributes ?? {}).join(' · ') || item.variantSku || ''} · Qty {item.quantity}
                      </Text>
                    </View>
                    <Text variant="bodySm" weight="semibold">
                      {formatMoney(item.totalPrice)}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </Card>
          </View>

          <Card style={{ gap: space[2] }}>
            {[
              ['Items', formatMoney(o.subtotal)],
              ...(parseMoney(o.discountAmount) > 0 ? [['Discount', `−${formatMoney(o.discountAmount)}`]] : []),
              ['Delivery', parseMoney(o.shippingAmount) === 0 ? 'Free' : formatMoney(o.shippingAmount)],
              ['GST', formatMoney(o.taxAmount)],
            ].map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="bodySm" color={colors.textSecondary}>
                  {k}
                </Text>
                <Text variant="bodySm">{v}</Text>
              </View>
            ))}
            <Divider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="headingSm">Total</Text>
              <Text variant="headingSm">{formatMoney(o.totalAmount)}</Text>
            </View>
          </Card>

          <Card style={{ gap: space[1] }}>
            <Text variant="label" color={colors.textSecondary}>
              DELIVERING TO
            </Text>
            <Text variant="bodySm" weight="semibold">
              {o.shippingAddress.fullName}
            </Text>
            <Text variant="bodySm" color={colors.textSecondary}>
              {formatAddress({ line1: o.shippingAddress.line1, line2: o.shippingAddress.line2 ?? null, city: o.shippingAddress.city, state: o.shippingAddress.state, postalCode: o.shippingAddress.postalCode })}
            </Text>
            <Text variant="bodySm" color={colors.textSecondary}>
              {o.shippingAddress.phone}
            </Text>
          </Card>

          {o.statusHistory.length ? (
            <View style={{ gap: space[2] }}>
              <Text variant="headingSm" accessibilityRole="header">
                Timeline
              </Text>
              <Card style={{ gap: space[3] }}>
                {[...o.statusHistory].reverse().map((h) => (
                  <View key={h.id} style={{ flexDirection: 'row', gap: space[3] }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand, marginTop: 6 }} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodySm" weight="medium">
                        {statusLabel(h.toStatus)}
                        {h.paymentStatusTo && h.paymentStatusTo !== h.paymentStatusFrom ? ` · ${statusLabel(h.paymentStatusTo)}` : ''}
                      </Text>
                      {h.notes ? (
                        <Text variant="tiny" color={colors.textSecondary}>
                          {h.notes}
                        </Text>
                      ) : null}
                      <Text variant="tiny" color={colors.textMuted}>
                        {formatDateTime(h.createdAt)}
                      </Text>
                    </View>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          <View style={{ gap: space[2] }}>
            {o.paymentStatus === 'captured' ? <Button title="Download invoice" variant="outline" fullWidth onPress={shareInvoice} loading={invoiceBusy} icon={<Ionicons name="document-outline" size={18} color={colors.text} />} /> : null}
            <Button title="Buy again" variant="outline" fullWidth onPress={() => reorder.mutate(o.id, { onSuccess: () => router.push('/(tabs)/cart') })} loading={reorder.isPending} />
            {o.canReturn ? <Button title="Return or replace" variant="outline" fullWidth onPress={() => router.push({ pathname: '/account/returns/new', params: { orderId: o.id } })} /> : null}
            {o.canCancel ? <Button title="Cancel order" variant="ghost" fullWidth onPress={confirmCancel} loading={cancel.isPending} /> : null}
            <Button title="Need help with this order?" variant="ghost" fullWidth onPress={() => router.push('/pages/contact')} />
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
