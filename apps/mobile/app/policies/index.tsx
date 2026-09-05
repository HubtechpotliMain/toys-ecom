import { FlatList } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Card, ErrorState, LoadingState, Pressable, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { contentApi } from '@/features/account/api';
import { STALE } from '@/core/api/query-client';

export default function PoliciesRoute() {
  const policies = useQuery({ queryKey: ['content', 'policies'], queryFn: ({ signal }) => contentApi.policies(signal), staleTime: STALE.long });
  return (
    <Screen>
      <Header title="Policies" />
      {policies.isLoading ? (
        <LoadingState />
      ) : policies.isError ? (
        <ErrorState error={policies.error} onRetry={() => void policies.refetch()} />
      ) : (
        <FlatList
          data={policies.data ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: space[4], gap: space[2] }}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={() => router.push({ pathname: '/policies/[slug]', params: { slug: item.slug } })}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
                <Text variant="bodyMd" style={{ flex: 1 }}>
                  {item.title}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Card>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
