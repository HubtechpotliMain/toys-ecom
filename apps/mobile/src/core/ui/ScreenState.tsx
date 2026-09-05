import { memo, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { Text } from './Text';
import { colors, space } from './theme';
import { errorMessage, isApiClientError } from '@/core/api/errors';

interface StateProps {
  title: string;
  message?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  action?: { label: string; onPress: () => void; loading?: boolean };
  secondaryAction?: { label: string; onPress: () => void };
  compact?: boolean;
}

function Centered({ children, compact }: { children: ReactNode; compact?: boolean }) {
  return (
    <View style={{ flex: compact ? 0 : 1, alignItems: 'center', justifyContent: 'center', padding: space[6], paddingVertical: compact ? space[8] : space[6], gap: space[3] }}>
      {children}
    </View>
  );
}

export const LoadingState = memo(function LoadingState({ label = 'Loading…', compact }: { label?: string; compact?: boolean }) {
  return (
    <Centered compact={compact}>
      <ActivityIndicator color={colors.brand} size="large" accessibilityLabel={label} />
      <Text variant="bodySm" color={colors.textMuted} accessibilityLiveRegion="polite">
        {label}
      </Text>
    </Centered>
  );
});

export const EmptyState = memo(function EmptyState({ title, message, icon = 'cube-outline', action, secondaryAction, compact }: StateProps) {
  return (
    <Centered compact={compact}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.highlightSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={34} color={colors.primary[500]} />
      </View>
      <Text variant="headingMd" align="center" accessibilityRole="header">
        {title}
      </Text>
      {message ? (
        <Text variant="bodySm" color={colors.textSecondary} align="center">
          {message}
        </Text>
      ) : null}
      {action ? <Button title={action.label} onPress={action.onPress} loading={action.loading} style={{ marginTop: space[2] }} /> : null}
      {secondaryAction ? <Button title={secondaryAction.label} onPress={secondaryAction.onPress} variant="ghost" /> : null}
    </Centered>
  );
});

export const ErrorState = memo(function ErrorState({
  error,
  title,
  onRetry,
  retrying,
  compact,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
}) {
  const offline = isApiClientError(error) && error.isOffline;
  return (
    <Centered compact={compact}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.errorSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={offline ? 'cloud-offline-outline' : 'alert-circle-outline'} size={34} color={colors.error} />
      </View>
      <Text variant="headingMd" align="center" accessibilityRole="header" accessibilityLiveRegion="assertive">
        {title ?? (offline ? "You're offline" : 'Something went wrong')}
      </Text>
      <Text variant="bodySm" color={colors.textSecondary} align="center">
        {errorMessage(error)}
      </Text>
      {onRetry ? <Button title="Try again" onPress={onRetry} loading={retrying} style={{ marginTop: space[2] }} /> : null}
    </Centered>
  );
});

/**
 * Standard four-state wrapper: loading → error → empty → content.
 * Keeps every screen honest about all of its states.
 */
export function ScreenState<T>({
  status,
  error,
  data,
  isEmpty,
  onRetry,
  retrying,
  loading,
  empty,
  children,
}: {
  status: 'pending' | 'error' | 'success';
  error?: unknown;
  data: T | undefined;
  isEmpty?: (data: T) => boolean;
  onRetry?: () => void;
  retrying?: boolean;
  loading?: ReactNode;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (status === 'pending' && data === undefined) return <>{loading ?? <LoadingState />}</>;
  if (status === 'error' && data === undefined) return <ErrorState error={error} onRetry={onRetry} retrying={retrying} />;
  if (data === undefined) return <>{loading ?? <LoadingState />}</>;
  if (isEmpty?.(data)) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
  return <>{children(data)}</>;
}
