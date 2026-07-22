'use client';

import { ErrorState as BaseErrorState } from '@repo/ui/error-state';
import { getQueryErrorMessage } from '@/lib/api-client';

export interface AdminErrorStateProps {
  message?: string;
  /** React Query / fetch error — preferred over a generic message */
  error?: unknown;
  onRetry?: () => void;
}

export function ErrorState({ message, error, onRetry }: AdminErrorStateProps) {
  const resolved =
    message ?? (error !== undefined ? getQueryErrorMessage(error) : 'Something went wrong.');
  return <BaseErrorState message={resolved} onRetry={onRetry} />;
}
