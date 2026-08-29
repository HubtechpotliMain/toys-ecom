import Link from 'next/link';
import Image from 'next/image';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { Collection } from '@/lib/api-types';
import { isOptimizableImageHost } from '@/lib/image-utils';

/**
 * Editorial collections: one featured lead + supporting grid (not uniform 3-up).
 */
export function FeaturedCollections({ collections }: { collections: Collection[] }) {
  if (!collections.length) return null;

  const [featured, ...rest] = collections;
  const supporting = rest.slice(0, 4);

  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <SectionHeader
        title="Featured Collections"
        subtitle="Hand-picked for birthdays, festivals, and everyday delight"
        action={
          <Button asChild variant="ghost" className="font-semibold">
            <Link href="/collections/best-sellers">
              View all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
        className="mb-8"
      />

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        {featured ? (
          <Link
            href={`/collections/${featured.slug}`}
            className="group relative col-span-full min-h-[280px] overflow-hidden rounded-[10px] bg-surface-mist lg:col-span-7 lg:min-h-[420px]"
          >
            {featured.imageUrl ? (
              <Image
                src={featured.imageUrl}
                alt={featured.name}
                fill
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                sizes="(max-width: 1024px) 100vw, 58vw"
                unoptimized={!isOptimizableImageHost(featured.imageUrl)}
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 md:p-8">
              <p className="text-xs font-medium uppercase tracking-wider text-white/80">Collection</p>
              <h3 className="mt-1 font-display text-2xl font-bold text-white md:text-3xl">
                {featured.name}
              </h3>
              {featured.description ? (
                <p className="mt-2 line-clamp-2 max-w-md text-sm text-white/85">{featured.description}</p>
              ) : null}
            </div>
          </Link>
        ) : null}

        <div className="col-span-full grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
          {supporting.map((col) => (
            <Link
              key={col.id}
              href={`/collections/${col.slug}`}
              className="group flex gap-4 rounded-[10px] border border-black/[0.04] bg-surface-snow p-3 shadow-soft transition-shadow hover:shadow-lift"
            >
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-mist">
                {col.imageUrl ? (
                  <Image
                    src={col.imageUrl}
                    alt={col.name}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    sizes="80px"
                    unoptimized={!isOptimizableImageHost(col.imageUrl)}
                  />
                ) : null}
              </div>
              <div className="min-w-0 self-center">
                <h3 className="font-semibold text-foreground group-hover:underline">{col.name}</h3>
                {col.description ? (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{col.description}</p>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
