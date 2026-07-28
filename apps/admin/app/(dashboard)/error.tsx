'use client';

import { useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[admin:route-error]', error);
  }, [error]);

  return (
    <>
      <PageHeader title="Something unexpected happened" description="This section hit an error, but the rest of the admin still works." />
      <Card className="border-destructive/20">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <AlertCircle className="mb-4 h-10 w-10 text-destructive" />
          <p className="mb-2 text-sm font-medium">We could not load this page</p>
          <p className="mb-6 max-w-md text-sm text-muted-foreground">
            {error.message || 'An unexpected error occurred. Try again or navigate to another section.'}
          </p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={reset}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Try again
            </Button>
            <Button variant="secondary" onClick={() => (window.location.href = '/dashboard')}>
              Go to dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
