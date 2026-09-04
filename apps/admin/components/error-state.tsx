'use client';

import { ErrorState as BaseErrorState } from '@repo/ui/error-state';
import { getQueryErrorMessage, isPermissionDenied } from '@/lib/api-client';
import { AccessRestricted } from '@/components/access-restricted';

export interface AdminErrorStateProps {
  message?: string;
  /** React Query / fetch error — preferred over a generic message */
  error?: unknown;
  onRetry?: () => void;
  /** Section name for the Access Restricted copy, e.g. "Roles & Permissions". */
  section?: string;
}

export function ErrorState({ message, error, onRetry, section }: AdminErrorStateProps) {
  // A 403 is not an error the operator can retry their way out of, and
  // "Request failed (403)" next to a Try again button invites them to hammer it.
  // Every page already routes query failures through here, so recognising the
  // permission case in one place gives the whole console the same answer.
  if (error !== undefined && isPermissionDenied(error)) {
    return <AccessRestricted section={section} />;
  }

  const resolved =
    message ?? (error !== undefined ? getQueryErrorMessage(error) : 'Something went wrong.');
  return <BaseErrorState message={resolved} onRetry={onRetry} />;
}
