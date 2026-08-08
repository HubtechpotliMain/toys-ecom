import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { AGE_BANDS } from '@/lib/navigation';

/**
 * Horizontal age journey — type-led editorial tiles, numbered like a catalog index.
 * Sharp corners, restrained emoji accent, snap-scroll peek on mobile.
 */
export function ShopByAge() {
  return (
    <section className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionHeader
          title="Explore by Age"
          subtitle="Find the perfect toy for every stage"
          className="mb-8"
        />
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-thin md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
          {AGE_BANDS.map((age, index) => (
            <Link
              key={age.href}
              href={age.href}
              className="group flex min-w-[9.5rem] shrink-0 snap-start flex-col justify-between rounded border border-black/[0.06] bg-surface-snow p-5 shadow-soft transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-black/[0.12] hover:shadow-lift focus-visible:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 md:min-w-0"
            >
              <div className="flex items-start justify-between">
                <span className="font-display text-3xl font-bold tracking-tight text-spark-500/90 transition-colors group-hover:text-joy-600">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-xl leading-none" aria-hidden>
                  {age.emoji}
                </span>
              </div>
              <span className="mt-6 text-sm font-semibold text-foreground">{age.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
