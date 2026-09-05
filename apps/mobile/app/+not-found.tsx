import { router } from 'expo-router';
import { EmptyState } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';

export default function NotFoundRoute() {
  return (
    <Screen>
      <Header title="" />
      <EmptyState title="We couldn't find that page" message="The link may be old or the item may have been removed." icon="compass-outline" action={{ label: 'Go to Home', onPress: () => router.replace('/(tabs)') }} />
    </Screen>
  );
}
