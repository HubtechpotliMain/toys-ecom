import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@repo/ui/button';

// HTTP 404 is already set by Next.js when this boundary activates.
// The explicit noindex below guards against edge cases (cached CDN responses,
// less-sophisticated bots) that may not respect the status code alone.
export const metadata: Metadata = {
  title: 'Page Not Found | Khilona Junction',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-6xl font-bold text-primary">404</h1>
      <h2 className="mt-4 text-2xl font-semibold">Page not found</h2>
      <p className="mt-2 max-w-md text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Go home</Link>
      </Button>
    </div>
  );
}
