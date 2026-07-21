import { Suspense } from 'react';
import MagicLinkClient from './magic-client';

export default function MagicLinkPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[50vh] max-w-md items-center justify-center px-4">
          <p className="text-sm text-stone-600">Loading…</p>
        </main>
      }
    >
      <MagicLinkClient />
    </Suspense>
  );
}
