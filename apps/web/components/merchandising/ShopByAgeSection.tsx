import Link from 'next/link';
import Image from 'next/image';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import type { AgeGroupDto } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface Props {
  ageGroups: AgeGroupDto[];
  title?: string;
  subtitle?: string;
}

function formatRange(ag: AgeGroupDto): string | null {
  if (ag.minAge === null) return null;
  const unit = ag.unit ?? 'years';
  if (ag.maxAge === null) return `${ag.minAge}+ ${unit}`;
  return `${ag.minAge}–${ag.maxAge} ${unit}`;
}

/**
 * Shop by Age — deliberate 3-column grid on mobile (no horizontal overflow),
 * responsive grid on desktop that uses the full container width without
 * wrapping into an awkward orphan row for the canonical 7-band set.
 */
export function ShopByAgeSection({ ageGroups, title = 'Shop by Age', subtitle = 'Find the perfect toy for every stage' }: Props) {
  const active = ageGroups
    .filter((a) => a.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (!active.length) return null;

  return (
    <section className="py-8 md:py-12" aria-label={title}>
      <div className="mp-container">
        <SectionHeader title={title} subtitle={subtitle} className="mb-5" />

        <ul role="list" className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-7">
          {active.map((ag, index) => {
            const href = ag.canonicalPath ?? `/explore/age/${ag.slug}`;
            const rangeLabel = formatRange(ag);

            return (
              <li key={ag.id}>
                <Link
                  href={href}
                  aria-label={ag.name}
                  className="group flex h-full flex-col items-center gap-2.5 rounded-2xl border border-black/[0.06] bg-surface-snow p-3 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.12] hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 sm:p-4"
                >
                  <div className="relative aspect-square w-full max-w-[7rem] overflow-hidden rounded-full border-2 border-transparent bg-muted transition-all group-hover:border-joy-300">
                    {ag.imageUrl ? (
                      <Image
                        src={ag.imageUrl}
                        alt={`Toys for ${ag.name}`}
                        fill
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                        sizes="(max-width: 640px) 33vw, (max-width: 1024px) 20vw, 12vw"
                        loading={index < 7 ? 'eager' : 'lazy'}
                        unoptimized={!isOptimizableImageHost(ag.imageUrl)}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <span className="font-display text-xl font-bold text-spark-500/70">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="text-center">
                    <p className="text-xs font-semibold text-foreground sm:text-sm">{ag.name}</p>
                    {rangeLabel && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">{rangeLabel}</p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
