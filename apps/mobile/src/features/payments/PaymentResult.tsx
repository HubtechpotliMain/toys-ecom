import { memo } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCheckoutStore } from '@/features/checkout/store';
import { paymentPhaseCopy, type PaymentState } from './machine';
import { useAuthStore } from '@/features/auth/store';

const ICON: Record<string, { name: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  success: { name: 'checkmark-circle', color: colors.ok, bg: colors.okSoft },
  alreadyPaid: { name: 'checkmark-circle', color: colors.ok, bg: colors.okSoft },
  failedDefinitive: { name: 'close-circle', color: colors.error, bg: colors.errorSoft },
  error: { name: 'alert-circle', color: colors.error, bg: colors.errorSoft },
  pendingUnresolved: { name: 'time', color: colors.warn, bg: colors.warnSoft },
  closedByUser: { name: 'information-circle', color: colors.trust, bg: colors.info[50] },
};

/**
 * Terminal payment screen. Copy comes from the state machine so every phase
 * has one truthful message; "closed" is never shown as "failed".
 */
export const PaymentResult = memo(function PaymentResult({ state, onRetry, onPayAgain }: { state: PaymentState; onRetry: () => void; onPayAgain: () => void }) {
  const { title, body } = paymentPhaseCopy(state);
  const icon = ICON[state.phase] ?? ICON['error']!;
  const reset = useCheckoutStore((s) => s.reset);
  const signedIn = useAuthStore((s) => s.status === 'authenticated');
  const orderId = state.orderId;

  const goHome = () => {
    reset();
    router.replace('/(tabs)');
  };
  const viewOrder = () => {
    reset();
    if (orderId && signedIn) router.replace({ pathname: '/account/orders/[id]', params: { id: orderId } });
    else router.replace('/account/orders');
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
        {state.orderNumber ? (
          <Text variant="bodyMd" weight="semibold" align="center">
            Order {state.orderNumber}
          </Text>
        ) : null}
        <Text variant="bodyMd" color={colors.textSecondary} align="center">
          {body}
        </Text>
        <View style={{ width: '100%', gap: space[2], marginTop: space[4] }}>
          {state.phase === 'success' || state.phase === 'alreadyPaid' ? (
            <>
              <Button title="View order" size="lg" fullWidth onPress={viewOrder} />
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
              <Button title="Pay later from My Orders" variant="ghost" fullWidth onPress={viewOrder} />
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
