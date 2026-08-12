import Link from 'next/link';
import Image from 'next/image';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import type { AgeGroupDto } from '@repo/types';

interface Props {
  ageGroups: AgeGroupDto[];
  title?: string;
  subtitle?: string;
}

export function ShopByAgeSection({ ageGroups, title = 'Shop by Age', subtitle }: Props) {
  const active = ageGroups.filter((a) => a.isActive);
  if (!active.length) return null;

  return (
    <section className="py-12 md:py-16" aria-label={title}>
      <div className="container mx-auto px-4">
        <SectionHeader title={title} subtitle={subtitle} className="mb-8" />

        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-thin md:mx-0 md:grid md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-5"
          style={{ gridTemplateColumns: `repeat(${Math.min(active.length, 5)}, 1fr)` }}
        >
          {active.map((ag, index) => {
            const href = ag.canonicalPath ?? `/explore/age/${ag.slug}`;
            const rangeLabel = ag.minAge !== null && ag.maxAge !== null
              ? `${ag.minAge}–${ag.maxAge} ${ag.unit ?? 'years'}`
              : null;

            return (
              <Link
                key={ag.id}
                href={href}
                aria-label={ag.name}
                className="group flex min-w-[9rem] shrink-0 snap-start flex-col items-center gap-3 rounded-2xl border border-black/[0.06] bg-surface-snow p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.12] hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 md:min-w-0"
              >
                {/* Image circle */}
                <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-transparent bg-muted transition-all group-hover:border-joy-300 md:h-28 md:w-28">
                  {ag.imageUrl ? (
                    <Image
                      src={ag.imageUrl}
                      alt={ag.name}
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                      sizes="112px"
                      loading={index < 5 ? 'eager' : 'lazy'}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <span className="font-display text-2xl font-bold text-spark-500/70">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </div>
                  )}
                </div>

                {/* Label */}
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground">{ag.name}</p>
                  {rangeLabel && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{rangeLabel}</p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
