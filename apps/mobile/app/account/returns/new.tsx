import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Chip, ErrorState, Field, LoadingState, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { returnsApi } from '@/features/orders/api';
import { useOrder } from '@/features/orders/hooks';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { errorMessage } from '@/core/api/errors';
import { qk } from '@/core/api/query-keys';

const REASONS = ['Damaged or defective', 'Wrong item received', 'Not as described', 'Changed my mind', 'Other'];

export default function NewReturnRoute() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const id = String(orderId ?? '');
  const auth = useAuthStore((s) => s.status);
  const order = useOrder(id);
  const eligibility = useQuery({ queryKey: ['returns', 'eligibility', id], queryFn: () => returnsApi.eligibility(id), enabled: Boolean(id) && auth === 'authenticated' });
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const qc = useQueryClient();
  const submit = useMutation({
    mutationFn: () =>
      returnsApi.create({
        orderId: id,
        reason,
        description: details.trim() || undefined,
        items: Object.entries(selected)
          .filter(([, q]) => q > 0)
          .map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.orders.all });
      toast.success('Return request submitted. We will review it shortly.');
      router.back();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't submit the return request.")),
  });

  if (auth !== 'authenticated') return <RequireAuth />;

  const items = order.data?.items ?? [];
  const valid = reason && Object.values(selected).some((q) => q > 0);

  return (
    <Screen>
      <Header title="Return or replace" subtitle={order.data ? `#${order.data.orderNumber}` : undefined} />
      {order.isLoading || eligibility.isLoading ? (
        <LoadingState />
      ) : order.isError ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : eligibility.data && eligibility.data.eligible === false ? (
        <ErrorState error={new Error(eligibility.data.reason ?? 'not eligible')} title="Not eligible for return" />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }} keyboardShouldPersistTaps="handled">
          <Text variant="headingSm">Select items</Text>
          {items.map((it) => {
            const q = selected[it.id] ?? 0;
            return (
              <Card key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodySm" weight="medium" numberOfLines={2}>
                    {it.productName}
                  </Text>
                  <Text variant="tiny" color={colors.textMuted}>
                    Ordered {it.quantity}
                  </Text>
                </View>
                <Chip label={q > 0 ? `Returning ${q}` : 'Select'} selected={q > 0} onPress={() => setSelected((s) => ({ ...s, [it.id]: q > 0 ? 0 : it.quantity }))} />
              </Card>
            );
          })}
          <Text variant="headingSm">Reason</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {REASONS.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          <Field label="Tell us more (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
          <Button title="Submit return request" size="lg" fullWidth disabled={!valid} loading={submit.isPending} onPress={() => submit.mutate()} />
        </ScrollView>
      )}
    </Screen>
  );
}
