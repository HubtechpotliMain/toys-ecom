import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import * as Sentry from '@sentry/react-native';
import { initSentry } from '@/core/observability/sentry';
import { queryClient, queryPersister, shouldPersistQuery, PERSIST_BUSTER } from '@/core/api/query-client';
import { startNetworkMonitor } from '@/core/network/netinfo';
import { OfflineBanner } from '@/core/network/OfflineBanner';
import { ToastHost, colors } from '@/core/ui';
import { useAuthStore } from '@/features/auth/store';
import { analytics } from '@/core/analytics/analytics';
import { pushNotifications } from '@/core/notifications/push';
import { startLinkingHandler } from '@/core/linking/handler';
import { UpdateGate } from '@/features/account/components/UpdateGate';
import { logger } from '@/core/observability/logger';

initSentry();
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export { ErrorBoundary } from '@/core/ui/ErrorBoundary';

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Manrope_600SemiBold, Manrope_700Bold });
  const restore = useAuthStore((s) => s.restore);
  const status = useAuthStore((s) => s.status);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    startNetworkMonitor();
    pushNotifications.configure();
    analytics.start();
    restore()
      .catch((err) => logger.error('boot.restore', err))
      .finally(() => setBooted(true));
    const stopLinking = startLinkingHandler();
    return stopLinking;
  }, [restore]);

  const ready = (fontsLoaded || Boolean(fontError)) && booted && status !== 'restoring';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.highlightSoft }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: queryPersister, buster: PERSIST_BUSTER, maxAge: 24 * 60 * 60 * 1000, dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && shouldPersistQuery(q.queryKey) } }}
        >
          <QueryClientProvider client={queryClient}>
            <BottomSheetModalProvider>
              <StatusBar style="dark" />
              <OfflineBanner />
              <UpdateGate>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="auth/login" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
                  <Stack.Screen name="auth/register" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
                  <Stack.Screen name="auth/forgot" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
                  <Stack.Screen name="checkout" options={{ gestureEnabled: false }} />
                  <Stack.Screen name="+not-found" />
                </Stack>
              </UpdateGate>
              <ToastHost />
            </BottomSheetModalProvider>
          </QueryClientProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
