import { useEffect, useRef, useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Field, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { ordersApi } from '@/features/orders/api';
import { errorMessage } from '@/core/api/errors';
import { statusLabel } from '@/core/utils/format';
import { analytics } from '@/core/analytics/analytics';

interface TrackResult {
  orderNumber?: string;
  status?: string;
  paymentStatus?: string;
  shipment?: { courierName?: string | null; awbCode?: string | null; trackingUrl?: string | null } | null;
  estimatedDelivery?: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Guest order tracking by order number + email (rate-limited server-side:
 * 5/min). Arriving from the payment result screen prefills both fields and
 * looks the order up once.
 */
export default function TrackOrderRoute() {
  const params = useLocalSearchParams<{ orderNumber?: string; email?: string }>();
  const [orderNumber, setOrderNumber] = useState(params.orderNumber ? String(params.orderNumber) : '');
  const [email, setEmail] = useState(params.email ? String(params.email) : '');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoRan = useRef(false);

  useEffect(() => analytics.screen('track_order'), []);

  const submit = async (num = orderNumber, mail = email) => {
    const n = num.trim().toUpperCase();
    const m = mail.trim().toLowerCase();
    if (!n) return setError('Enter your order number.');
    if (!EMAIL_RE.test(m)) return setError('Enter the email you used at checkout.');
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = (await ordersApi.track(n, m)) as TrackResult;
      setResult(res);
    } catch (err) {
      setError(errorMessage(err, "We couldn't find an order with those details."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (autoRan.current) return;
    if (params.orderNumber && params.email) {
      autoRan.current = true;
      // Deferred: the lookup sets state, and effects must not do so synchronously.
      const t = setTimeout(() => void submit(String(params.orderNumber), String(params.email)), 0);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paid = result?.paymentStatus === 'captured';

  return (
    <Screen>
      <Header title="Track an order" />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
        <Text variant="bodySm" color={colors.textSecondary}>
          Enter the order number from your confirmation email and the email you used at checkout.
        </Text>
        <Field label="Order number" value={orderNumber} onChangeText={setOrderNumber} autoCapitalize="characters" autoCorrect={false} placeholder="KJ-2026-000123" returnKeyType="next" />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" error={error} returnKeyType="search" onSubmitEditing={() => void submit()} />
        <Button title="Track" size="lg" fullWidth onPress={() => void submit()} loading={busy} disabled={!orderNumber.trim() || !email.trim()} />
        {result ? (
          <Card style={{ gap: space[2] }}>
            <Text variant="headingSm">#{result.orderNumber ?? orderNumber.trim().toUpperCase()}</Text>
            <Badge label={statusLabel(result.status)} tone={result.status === 'delivered' ? 'success' : result.status === 'cancelled' || result.status === 'failed' ? 'danger' : 'info'} />
            {result.paymentStatus ? (
              <Text variant="bodySm" color={paid ? colors.ok : colors.textSecondary}>
                Payment: {statusLabel(result.paymentStatus)}
              </Text>
            ) : null}
            {result.estimatedDelivery ? <Text variant="bodySm">Expected by {result.estimatedDelivery}</Text> : null}
            {result.shipment?.courierName ? (
              <Text variant="bodySm">
                {result.shipment.courierName}
                {result.shipment.awbCode ? ` · AWB ${result.shipment.awbCode}` : ''}
              </Text>
            ) : null}
            {result.shipment?.trackingUrl ? <Button title="Track shipment" size="sm" variant="outline" icon={<Ionicons name="open-outline" size={16} color={colors.text} />} onPress={() => void Linking.openURL(result.shipment!.trackingUrl!)} /> : null}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
