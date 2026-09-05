import { useEffect } from 'react';
import { View } from 'react-native';
import * as Sentry from '@sentry/react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { Button, Text, colors, space } from '@/core/ui';

/**
 * Route-level error boundary (expo-router mounts it per route). Reports to
 * Sentry and offers a retry instead of a red screen.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[3], backgroundColor: colors.background }}>
      <Text variant="headingLg" align="center" accessibilityRole="header">
        Something went wrong
      </Text>
      <Text variant="bodySm" color={colors.textSecondary} align="center">
        {"We've been notified. Please try again."}
      </Text>
      <Button title="Try again" onPress={() => void retry()} />
    </View>
  );
}
