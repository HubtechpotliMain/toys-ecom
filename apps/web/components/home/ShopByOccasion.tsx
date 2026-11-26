import Link from 'next/link';
import { SectionHeader } from '@repo/ui/patterns/section-header';

// Birthday, Return Gifts and Festivals pointed at collections that do not
// exist (404). The first two now lead to the occasion pages that do; there
// is no festival page yet, so that tile opens the gift finder until one is
// created (owner decision D7).
const OCCASIONS = [
  { label: 'Birthday', href: '/explore/occasion/birthday-gifts', emoji: '🎂', sub: 'Make it special' },
  { label: 'Return Gifts', href: '/explore/occasion/return-gifts', emoji: '🎁', sub: 'Under budget' },
  { label: 'Festivals', href: '/explore/gift-finder', emoji: '✨', sub: 'Celebrate joy' },
  { label: 'Learning', href: '/collections/educational-toys', emoji: '📚', sub: 'Grow & discover' },
  { label: 'Outdoor Play', href: '/collections/outdoor-toys', emoji: '☀️', sub: 'Active fun' },
  { label: 'Indoor Play', href: '/collections/indoor-toys', emoji: '🏠', sub: 'Rainy day fun' },
] as const;

export function ShopByOccasion() {
  return (
    <section className="overflow-hidden py-8 md:py-12">
      <div className="mp-container">
        <SectionHeader
          title="Shop by Occasion"
          subtitle="The right toy for every moment"
          className="mb-5"
        />
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-thin md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
          {OCCASIONS.map((occasion) => (
            <Link
              key={occasion.href}
              href={occasion.href}
              className="group flex min-w-[9.5rem] shrink-0 snap-start flex-col gap-3 rounded border border-black/[0.06] bg-surface-snow p-5 shadow-soft transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-spark-500/30 hover:shadow-lift focus-visible:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 md:min-w-0"
            >
              <span className="text-2xl leading-none" aria-hidden>{occasion.emoji}</span>
              <div>
                <p className="text-sm font-bold text-surface-ink">{occasion.label}</p>
                <p className="mt-0.5 text-xs text-surface-ink-muted">{occasion.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
