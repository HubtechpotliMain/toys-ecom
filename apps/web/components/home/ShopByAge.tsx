import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { AGE_BANDS } from '@/lib/navigation';

export function ShopByAge() {
  return (
    <section className="bg-surface-mist/40 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionHeader title="Explore by Age" subtitle="Find the perfect toy for every stage" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {AGE_BANDS.map((age) => (
            <Link
              key={age.href}
              href={age.href}
              className="group flex flex-col items-center rounded-friendly border border-border/60 bg-surface-snow p-4 text-center shadow-soft transition-all hover:-translate-y-1 hover:shadow-lift"
            >
              <span className="text-3xl">{age.emoji}</span>
              <span className="mt-2 text-sm font-semibold group-hover:text-joy-700">{age.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
