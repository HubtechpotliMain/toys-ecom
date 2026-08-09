import Link from 'next/link';

/**
 * Empty-state fallback shown only when no admin-configured `hero` banner
 * slot exists yet (apps/admin/app/(dashboard)/banners, position "Hero").
 * Responsive stage — matches the CMS hero ratios so there's no
 * layout shift once a real banner is uploaded.
 */
export function HeroBanner() {
  return (
    <section
      aria-label="Khilona Junction"
      className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-mp-brand-primary/15 sm:aspect-[16/9] md:aspect-[21/9] lg:mx-auto lg:aspect-[5/2] lg:w-4/5 lg:max-w-[1440px]"
    >
      <div className="flex flex-col items-center gap-mp-6 px-mp-9 text-center">
        <p className="text-mp-4xl font-bold tracking-tight text-mp-text-primary">
          Big Toys. Big Adventures.
        </p>
        <p className="text-mp-xl text-mp-text-secondary">Shop Kids&apos; Favorites</p>
        <Link
          href="/products"
          className="mt-mp-4 inline-flex h-11 items-center rounded-mp-sm bg-mp-brand-primary px-mp-11 text-mp-xl font-semibold text-mp-text-primary transition-opacity duration-mp-instant hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
        >
          Shop Now
        </Link>
      </div>
    </section>
  );
}
