import { Suspense } from 'react';
import MagicLinkClient from './magic-client';
import { Skeleton } from '@repo/ui/skeleton';

export default function MagicLinkPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[50vh] max-w-md items-center justify-center px-4">
          <Skeleton className="h-24 w-full rounded-friendly" />
        </main>
      }
    >
      <MagicLinkClient />
    </Suspense>
  );
}
