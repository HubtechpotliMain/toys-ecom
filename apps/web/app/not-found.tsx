import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { AGE_BANDS } from '@/lib/navigation';

// HTTP 404 is set by Next.js when this boundary activates, and Next also
// emits its own `<meta name="robots" content="noindex">` here. The page used
// to add a second robots meta (noindex, nofollow); two conflicting robots
// tags on one page is an audit error, so this file no longer sets one.
//
// `title` must be `{ absolute: ... }`: the root layout's title template
// ('%s | Khilona Junction') would otherwise append the site name twice.
export const metadata: Metadata = {
  title: { absolute: 'Page Not Found | Khilona Junction' },
};

/**
 * The largest live categories (sitemap, 26 Nov 2026). Static on purpose: a
 * 404 must render even when the catalogue API is slow or down.
 */
const TOP_CATEGORIES = [
  { href: '/categories/remote-control-rc', label: 'Remote Control Toys' },
  { href: '/categories/diecast', label: 'Diecast Cars' },
  { href: '/categories/action-figure', label: 'Action Figures' },
  { href: '/categories/plush-soft-toys', label: 'Soft Toys' },
  { href: '/categories/musical-toy', label: 'Musical Toys' },
  { href: '/categories/educational-learning', label: 'Educational Toys' },
  { href: '/categories/role-pretend-play', label: 'Pretend Play' },
  { href: '/categories/baby-toddler', label: 'Baby & Toddler' },
] as const;

export default function NotFound() {
  return (
    <div className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl font-bold text-primary" aria-hidden="true">
        404
      </p>
      <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has been moved. Search for a toy or
        start from one of our most popular categories.
      </p>

      {/* Plain GET form: works before JavaScript loads and for every crawler. */}
      <form action="/search" method="get" role="search" className="mt-6 flex w-full max-w-md gap-2">
        <label htmlFor="not-found-search" className="sr-only">
          Search toys
        </label>
        <input
          id="not-found-search"
          name="q"
          type="search"
          required
          placeholder="Search RC cars, soft toys, diecast..."
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base"
        />
        <Button type="submit" className="h-11">
          Search
        </Button>
      </form>

      <nav aria-label="Popular categories" className="mt-10 w-full max-w-2xl">
        <h2 className="text-lg font-semibold">Popular categories</h2>
        <ul className="mt-3 flex flex-wrap justify-center gap-2">
          {TOP_CATEGORIES.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className="inline-flex rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Shop by age" className="mt-8 w-full max-w-2xl">
        <h2 className="text-lg font-semibold">Shop by age</h2>
        <ul className="mt-3 flex flex-wrap justify-center gap-2">
          {AGE_BANDS.slice(0, 5).map((a) => (
            <li key={a.href}>
              <Link
                href={a.href}
                className="inline-flex rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                {a.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Button asChild variant="outline" className="mt-10">
        <Link href="/">Go to the homepage</Link>
      </Button>
    </div>
  );
}
