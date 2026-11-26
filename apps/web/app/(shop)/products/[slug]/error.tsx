'use client';

import { startTransition, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { reportClientError } from '@/lib/performance';

/**
 * Product-page error boundary.
 *
 * Almost every failure here is momentary: the page throws (rather than
 * caching a wrong "not found") when the API answers 429/5xx or times out, and
 * a product that is not yet in the page cache has nothing older to fall back
 * on. Showing "Something went wrong" for a blip the next request would not
 * hit cost a shopper the product. So the boundary first retries the render
 * itself — twice, quietly, behind a skeleton — and only then shows a message.
 *
 * Attempts are counted per product in sessionStorage so a failure that is not
 * transient cannot loop: the count lapses after a quiet minute.
 */
const AUTO_RETRY_DELAYS_MS = [700, 2_000];
const ATTEMPT_WINDOW_MS = 60_000;
const STORAGE_KEY = 'kj:pdp-retry';

interface AttemptRecord {
  path: string;
  count: number;
  at: number;
}

function readAttempts(path: string): number {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const rec = JSON.parse(raw) as AttemptRecord;
    if (rec.path !== path || Date.now() - rec.at > ATTEMPT_WINDOW_MS) return 0;
    return rec.count;
  } catch {
    return 0;
  }
}

function writeAttempts(path: string, count: number) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ path, count, at: Date.now() } satisfies AttemptRecord));
  } catch {
    /* private mode — retries still work, they just are not remembered */
  }
}

export default function ProductError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  // null until mounted: sessionStorage is browser-only, and the first paint
  // must match the server's (the skeleton).
  const [gaveUp, setGaveUp] = useState<boolean | null>(null);
  // Read through refs so the effect runs once per error: re-running it on a
  // new router or reset identity would count (and report) one failure twice.
  const latest = useRef({ router, reset });
  useEffect(() => {
    latest.current = { router, reset };
  });

  useEffect(() => {
    const path = window.location.pathname;
    const attempts = readAttempts(path);
    const delay = AUTO_RETRY_DELAYS_MS[attempts];
    if (delay === undefined) {
      setGaveUp(true);
      console.error('[pdp-error]', error.digest ?? error.message, error);
      reportClientError({
        message: error.message,
        stack: error.stack,
        source: 'pdp-boundary',
        digest: error.digest,
      });
      return;
    }
    setGaveUp(false);
    const timer = setTimeout(() => {
      writeAttempts(path, attempts + 1);
      // refresh() re-requests the server render; reset() re-mounts the page
      // segment once it arrives. Both in one transition, as Next recommends
      // for recovering from a server component error.
      startTransition(() => {
        latest.current.router.refresh();
        latest.current.reset();
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [error]);

  if (!gaveUp) return <ProductSkeleton />;

  return (
    <ShopContainer>
      <div className="mx-auto flex min-h-[40vh] max-w-lg flex-col items-center justify-center gap-4 py-16 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">This toy is taking a moment to load</h1>
        <p className="text-sm text-muted-foreground">
          Our shop is busy right now. Please try again — your cart is safe.
        </p>
        {error.digest ? <p className="text-xs text-muted-foreground">Reference: {error.digest}</p> : null}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            onClick={() => {
              writeAttempts(window.location.pathname, 0);
              // A full reload asks the edge afresh, which often already has the
              // page cached by now; a client-side reset alone could replay a
              // broken router state.
              window.location.reload();
            }}
          >
            Try again
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/products">Browse all toys</Link>
          </Button>
          <Button type="button" variant="ghost" asChild>
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </ShopContainer>
  );
}

function ProductSkeleton() {
  return (
    <div className="container mx-auto px-4 pb-8 pt-0 md:py-12" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading this toy…</span>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="aspect-square w-full animate-pulse rounded-2xl bg-muted" />
        <div className="flex flex-col gap-3 pt-2">
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="h-7 w-4/5 animate-pulse rounded bg-muted" />
          <div className="h-7 w-3/5 animate-pulse rounded bg-muted" />
          <div className="mt-2 h-8 w-32 animate-pulse rounded bg-muted" />
          <div className="mt-4 h-12 w-full animate-pulse rounded-xl bg-muted" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}
