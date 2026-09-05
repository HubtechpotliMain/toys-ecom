import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ErrorState, LoadingState, Text, colors, space } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { usePolicy } from '@/features/account/hooks';
import { htmlToPlainBlocks } from '@/core/utils/html';
import { formatDate } from '@/core/utils/format';

export default function PolicyRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const policy = usePolicy(String(slug ?? ''));
  return (
    <Screen>
      <Header title={policy.data?.title ?? 'Policy'} />
      {policy.isLoading ? (
        <LoadingState />
      ) : policy.isError || !policy.data ? (
        <ErrorState error={policy.error} onRetry={() => void policy.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
          {policy.data.updatedAt ? (
            <Text variant="tiny" color={colors.textMuted}>
              Last updated {formatDate(policy.data.updatedAt)}
            </Text>
          ) : null}
          {htmlToPlainBlocks(policy.data.content).map((b, i) => (
            <Text key={i} variant={b.heading ? 'headingSm' : 'bodyMd'} color={b.heading ? colors.text : colors.textSecondary}>
              {b.text}
            </Text>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}
