import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { AGE_BANDS } from '@/lib/navigation';

/**
 * Horizontal age journey — type-led, not emoji tile grid.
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
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 scrollbar-thin md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
          {AGE_BANDS.map((age, index) => (
            <Link
              key={age.href}
              href={age.href}
              className="group flex min-w-[9.5rem] flex-col justify-between rounded-[10px] border border-black/[0.04] bg-surface-snow p-5 shadow-soft transition-shadow hover:shadow-lift md:min-w-0"
            >
              <span className="font-display text-3xl font-bold tracking-tight text-spark-500/90 transition-colors group-hover:text-foreground">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="mt-6 text-sm font-semibold text-foreground">{age.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
