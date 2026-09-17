import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCheckoutStore } from '@/features/checkout/store';
import { paymentPhaseCopy, type PaymentState } from './machine';
import { useAuthStore } from '@/features/auth/store';
import { pushNotifications } from '@/core/notifications/push';

const ICON: Record<string, { name: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  success: { name: 'checkmark-circle', color: colors.ok, bg: colors.okSoft },
  alreadyPaid: { name: 'checkmark-circle', color: colors.ok, bg: colors.okSoft },
  failedDefinitive: { name: 'close-circle', color: colors.error, bg: colors.errorSoft },
  error: { name: 'alert-circle', color: colors.error, bg: colors.errorSoft },
  pendingUnresolved: { name: 'time', color: colors.warn, bg: colors.warnSoft },
  closedByUser: { name: 'information-circle', color: colors.trust, bg: colors.info[50] },
};

interface PaymentResultProps {
  state: PaymentState;
  onRetry: () => void;
  onPayAgain: () => void;
  /** Guest checkout phone — lets a guest reach order tracking after paying. */
  guestPhone?: string | null;
}

/**
 * Terminal payment screen. Copy comes from the state machine so every phase
 * has one truthful message; "closed" is never shown as "failed".
 */
export const PaymentResult = memo(function PaymentResult({ state, onRetry, onPayAgain, guestPhone }: PaymentResultProps) {
  const { title, body } = paymentPhaseCopy(state);
  const icon = ICON[state.phase] ?? ICON['error']!;
  const reset = useCheckoutStore((s) => s.reset);
  const signedIn = useAuthStore((s) => s.status === 'authenticated');
  const orderId = state.orderId;
  const orderNumber = state.orderNumber;
  const [pushNudge, setPushNudge] = useState<'hidden' | 'offer' | 'done'>('hidden');

  // The first confirmed order is the meaningful moment to ask for delivery updates (docs §10).
  useEffect(() => {
    if (state.phase !== 'success' || !signedIn || pushNotifications.hasPrompted()) return;
    let active = true;
    void pushNotifications.permissionStatus().then((s) => {
      if (active && s === 'undetermined') setPushNudge('offer');
    });
    return () => {
      active = false;
    };
  }, [signedIn, state.phase]);

  const goHome = () => {
    reset();
    router.replace('/(tabs)');
  };
  const viewOrder = () => {
    reset();
    if (signedIn) {
      if (orderId) router.replace({ pathname: '/account/orders/[id]', params: { id: orderId } });
      else router.replace('/account/orders');
      return;
    }
    // Guests have no order list; the tracking screen is prefilled for them.
    router.replace({ pathname: '/orders/track', params: { orderNumber: orderNumber ?? '', phone: guestPhone ?? '' } });
  };
  const payLater = () => {
    // Keep the draft: My Orders (or tracking) offers "Complete payment" later.
    if (signedIn && orderId) router.replace({ pathname: '/account/orders/[id]', params: { id: orderId } });
    else router.replace('/(tabs)');
  };

  return (
    <Screen>
      <Header title="" back={false} left={<View />} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[4] }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: icon.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon.name} size={56} color={icon.color} />
        </View>
        <Text variant="displayLg" align="center" accessibilityRole="header" accessibilityLiveRegion="assertive">
          {title}
        </Text>
        {orderNumber ? (
          <Text variant="bodyMd" weight="semibold" align="center">
            Order {orderNumber}
          </Text>
        ) : null}
        <Text variant="bodyMd" color={colors.textSecondary} align="center">
          {body}
        </Text>
        {!signedIn && (state.phase === 'success' || state.phase === 'pendingUnresolved') && guestPhone ? (
          <Text variant="bodySm" color={colors.textMuted} align="center">
            {`We've sent the details to +91 ${guestPhone}. Use Track an order any time with your order number and phone.`}
          </Text>
        ) : null}
        {pushNudge === 'offer' ? (
          <View style={{ width: '100%', padding: space[3], borderRadius: 12, backgroundColor: colors.highlightSoft, gap: space[2] }}>
            <Text variant="bodySm" weight="semibold">
              Want delivery updates on your phone?
            </Text>
            <Button title="Turn on notifications" size="sm" onPress={() => void pushNotifications.requestPermission().finally(() => setPushNudge('done'))} />
          </View>
        ) : null}
        <View style={{ width: '100%', gap: space[2], marginTop: space[4] }}>
          {state.phase === 'success' || state.phase === 'alreadyPaid' ? (
            <>
              <Button title={signedIn ? 'View order' : 'Track this order'} size="lg" fullWidth onPress={viewOrder} />
              <Button title="Continue shopping" variant="ghost" fullWidth onPress={goHome} />
            </>
          ) : state.phase === 'pendingUnresolved' ? (
            <>
              <Button title="Check order status" size="lg" fullWidth onPress={viewOrder} />
              <Button title="Back to home" variant="ghost" fullWidth onPress={goHome} />
            </>
          ) : state.phase === 'closedByUser' ? (
            <>
              <Button title="Pay now" size="lg" fullWidth onPress={() => { onRetry(); setTimeout(onPayAgain, 0); }} />
              <Button title="Change payment method" variant="outline" fullWidth onPress={onRetry} />
              <Button title={signedIn ? 'Pay later from My Orders' : 'Pay later'} variant="ghost" fullWidth onPress={payLater} />
            </>
          ) : (
            <>
              {state.retryable || state.phase === 'failedDefinitive' ? <Button title="Try again" size="lg" fullWidth onPress={() => { onRetry(); setTimeout(onPayAgain, 0); }} /> : null}
              <Button title="Back to cart" variant="outline" fullWidth onPress={() => { reset(); router.replace('/(tabs)/cart'); }} />
            </>
          )}
        </View>
      </View>
    </Screen>
  );
});
