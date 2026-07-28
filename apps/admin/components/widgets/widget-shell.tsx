'use client';

import type { LucideIcon } from 'lucide-react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Skeleton } from '@repo/ui/skeleton';
import { cn } from '@repo/ui/utils';
import { getQueryErrorMessage } from '@/lib/api-client';

export interface WidgetShellProps {
  title?: string;
  icon?: LucideIcon;
  loading?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRetry?: () => void;
  className?: string;
  children: ReactNode;
  /** Compact inline error for stat cards */
  variant?: 'card' | 'inline';
  skeleton?: ReactNode;
}

function DefaultSkeleton({ title }: { title?: string }) {
  return (
    <Card>
      {title ? (
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-32" />
        </CardHeader>
      ) : null}
      <CardContent className="space-y-3 py-6">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-3 w-40" />
      </CardContent>
    </Card>
  );
}

function WidgetError({
  message,
  onRetry,
  variant,
}: {
  message: string;
  onRetry?: () => void;
  variant: 'card' | 'inline';
}) {
  if (variant === 'inline') {
    return (
      <div className="flex flex-col items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-4">
        <div className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="mr-2 h-3 w-3" />
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <Card className="border-destructive/20">
      <CardContent className="flex flex-col items-center justify-center py-8 text-center">
        <AlertCircle className="mb-3 h-8 w-8 text-destructive" />
        <p className="mb-3 max-w-sm text-sm text-muted-foreground">{message}</p>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="mr-2 h-3 w-3" />
            Try again
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function WidgetEmpty({ title, description }: { title: string; description?: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        <p className="text-sm font-medium">{title}</p>
        {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </CardContent>
    </Card>
  );
}

/**
 * Enterprise widget lifecycle: Loading → Success → Retry → Empty → Error
 * Each widget manages its own state independently.
 */
export function WidgetShell({
  title,
  icon: Icon,
  loading,
  error,
  isEmpty,
  emptyTitle = 'No data yet',
  emptyDescription,
  onRetry,
  className,
  children,
  variant = 'card',
  skeleton,
}: WidgetShellProps) {
  if (loading) {
    return <div className={cn(className)}>{skeleton ?? <DefaultSkeleton title={title} />}</div>;
  }

  if (error) {
    return (
      <div className={cn(className)}>
        <WidgetError
          message={getQueryErrorMessage(error)}
          onRetry={onRetry}
          variant={variant}
        />
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className={cn(className)}>
        <WidgetEmpty title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  if (title && variant === 'card') {
    return (
      <Card className={cn(className)}>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    );
  }

  return <div className={cn(className)}>{children}</div>;
}
