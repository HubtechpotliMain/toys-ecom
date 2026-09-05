import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useAddresses, useDeleteAddress, useSaveAddress } from '@/features/account/hooks';
import { AddressForm, formatAddress } from '@/features/account/components/AddressForm';
import { useAuthStore } from '@/features/auth/store';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import type { AddressEntity } from '@/core/api/types';

export default function AddressesRoute() {
  const status = useAuthStore((s) => s.status);
  const addresses = useAddresses();
  const save = useSaveAddress();
  const remove = useDeleteAddress();
  const [editing, setEditing] = useState<AddressEntity | 'new' | null>(null);

  if (status !== 'authenticated') return <RequireAuth title="Sign in to manage addresses" />;

  if (editing) {
    const initial = editing === 'new' ? null : editing;
    return (
      <Screen>
        <Header title={initial ? 'Edit address' : 'New address'} left={<Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => setEditing(null)} style={{ padding: space[3] }}><Ionicons name="close" size={24} color={colors.text} /></Pressable>} />
        <AddressForm initial={initial} busy={save.isPending} onSubmit={(values) => save.mutate({ id: initial?.id, input: values }, { onSuccess: () => setEditing(null) })} />
      </Screen>
    );
  }

  const confirmDelete = (a: AddressEntity) =>
    Alert.alert('Remove address?', formatAddress(a), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(a.id) },
    ]);

  return (
    <Screen>
      <Header title="Addresses" />
      {addresses.isLoading ? (
        <LoadingState />
      ) : addresses.isError ? (
        <ErrorState error={addresses.error} onRetry={() => void addresses.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
          {addresses.data?.length ? (
            addresses.data.map((a) => (
              <Card key={a.id} style={{ gap: space[2] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <Text variant="headingSm" style={{ flex: 1 }}>
                    {a.fullName}
                  </Text>
                  {a.isDefault ? <Badge label="Default" tone="brand" /> : null}
                </View>
                <Text variant="bodySm" color={colors.textSecondary}>
                  {formatAddress(a)}
                </Text>
                <Text variant="bodySm" color={colors.textSecondary}>
                  {a.phone}
                </Text>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <Button title="Edit" size="sm" variant="outline" onPress={() => setEditing(a)} accessibilityLabel={`Edit address for ${a.fullName}`} />
                  {!a.isDefault ? <Button title="Set default" size="sm" variant="ghost" onPress={() => save.mutate({ id: a.id, input: { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2 ?? undefined, city: a.city, state: a.state, postalCode: a.postalCode, isDefault: true } })} /> : null}
                  <Button title="Remove" size="sm" variant="ghost" onPress={() => confirmDelete(a)} accessibilityLabel={`Remove address for ${a.fullName}`} />
                </View>
              </Card>
            ))
          ) : (
            <EmptyState title="No saved addresses" message="Add one to speed up checkout." icon="location-outline" compact />
          )}
          <Button title="Add new address" fullWidth icon={<Ionicons name="add" size={18} color={colors.textInverse} />} onPress={() => setEditing('new')} />
        </ScrollView>
      )}
    </Screen>
  );
}
