import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@repo/ui/button';

/**
 * Admin 404. Without this the console fell back to Next's unstyled default
 * page, which drops the operator outside the product with no way back.
 */
export default function AdminNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-[14px] border border-black/[0.06] bg-card p-10 text-center shadow-soft">
        <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Compass className="h-5 w-5" />
        </span>
        <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          404
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This admin route does not exist. It may have been renamed, or the link that brought you
          here is out of date.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/products">Products</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
