'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { reportClientError } from '@/lib/performance';

export default function ShopError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[shop-error]', error.digest ?? error.message, error);
    // Surfaces in the admin performance overview (and Sentry when configured).
    reportClientError({ message: error.message, stack: error.stack, source: 'route-boundary', digest: error.digest });
  }, [error]);

  return (
    <ShopContainer>
      <div className="mx-auto flex min-h-[40vh] max-w-lg flex-col items-center justify-center gap-4 py-16 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">
          We couldn&apos;t load this page. Try again, or head back to shopping.
        </p>
        {error.digest ? (
          <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={() => reset()}>
            Try again
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/categories">Browse categories</Link>
          </Button>
          <Button type="button" variant="ghost" asChild>
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </ShopContainer>
  );
}
