import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Card, Field, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { ordersApi } from '@/features/orders/api';
import { errorMessage } from '@/core/api/errors';
import { statusLabel } from '@/core/utils/format';

interface TrackResult {
  orderNumber?: string;
  status?: string;
  paymentStatus?: string;
  shipment?: { courierName?: string | null; awbCode?: string | null; trackingUrl?: string | null } | null;
  estimatedDelivery?: string | null;
}

/** Guest order tracking by order number + email (rate-limited server-side: 5/min). */
export default function TrackOrderRoute() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = (await ordersApi.track(orderNumber.trim(), email.trim().toLowerCase())) as TrackResult;
      setResult(res);
    } catch (err) {
      setError(errorMessage(err, "We couldn't find an order with those details."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Track an order" />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }} keyboardShouldPersistTaps="handled">
        <Text variant="bodySm" color={colors.textSecondary}>
          Enter the order number from your confirmation email and the email you used at checkout.
        </Text>
        <Field label="Order number" value={orderNumber} onChangeText={setOrderNumber} autoCapitalize="characters" autoCorrect={false} placeholder="KJ-2026-000123" />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={error} />
        <Button title="Track" size="lg" fullWidth onPress={submit} loading={busy} disabled={!orderNumber.trim() || !email.trim()} />
        {result ? (
          <Card style={{ gap: space[1] }}>
            <Text variant="headingSm">#{result.orderNumber ?? orderNumber}</Text>
            <Text variant="bodySm">Status: {statusLabel(result.status)}</Text>
            {result.paymentStatus ? <Text variant="bodySm">Payment: {statusLabel(result.paymentStatus)}</Text> : null}
            {result.shipment?.courierName ? (
              <Text variant="bodySm">
                {result.shipment.courierName} · {result.shipment.awbCode}
              </Text>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
