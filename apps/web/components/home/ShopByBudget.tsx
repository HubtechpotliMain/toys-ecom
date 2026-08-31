import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';

const BUDGET_BANDS = [
  { label: 'Under ₹299', href: '/products?maxPrice=299', emoji: '🪙', sub: 'Great value' },
  { label: '₹299–₹499', href: '/products?minPrice=299&maxPrice=499', emoji: '💛', sub: 'Popular picks' },
  { label: '₹499–₹999', href: '/products?minPrice=499&maxPrice=999', emoji: '⭐', sub: 'Top sellers' },
  { label: '₹999–₹1,999', href: '/products?minPrice=999&maxPrice=1999', emoji: '🎁', sub: 'Premium gifts' },
  { label: '₹2,000+', href: '/products?minPrice=2000', emoji: '✨', sub: 'Luxury play' },
] as const;

export function ShopByBudget() {
  return (
    <section className="overflow-hidden py-8 md:py-12">
      <div className="mp-container">
        <SectionHeader
          title="Shop by Budget"
          subtitle="Find the perfect toy for every price point"
          className="mb-5"
        />
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-thin md:mx-0 md:grid md:grid-cols-5 md:gap-4 md:overflow-visible md:px-0">
          {BUDGET_BANDS.map((band) => (
            <Link
              key={band.href}
              href={band.href}
              className="group flex min-w-[9.5rem] shrink-0 snap-start flex-col gap-3 rounded border border-black/[0.06] bg-surface-snow p-5 shadow-soft transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-spark-500/30 hover:shadow-lift focus-visible:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 md:min-w-0"
            >
              <span className="text-2xl leading-none" aria-hidden>{band.emoji}</span>
              <div>
                <p className="text-sm font-bold text-surface-ink">{band.label}</p>
                <p className="mt-0.5 text-xs text-surface-ink-muted">{band.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
