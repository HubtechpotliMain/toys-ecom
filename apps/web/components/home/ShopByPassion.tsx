import Link from 'next/link';
import Image from 'next/image';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { Button } from '@repo/ui/button';
import { ArrowRight } from 'lucide-react';
import type { DiscoveryDimensionNavItem } from '@/lib/api-types';
import { cn } from '@/lib/utils';

interface ShopByPassionProps {
  interests: DiscoveryDimensionNavItem[];
}

const FALLBACK_INTERESTS: DiscoveryDimensionNavItem[] = [
  { id: '1', type: 'interest', slug: 'cars-vehicles', name: 'Cars & Vehicles', icon: null, imageUrl: null, emoji: '🚗' },
  { id: '2', type: 'interest', slug: 'stem-learning', name: 'STEM & Learning', icon: null, imageUrl: null, emoji: '🔬' },
  { id: '3', type: 'interest', slug: 'action-figures', name: 'Action Figures', icon: null, imageUrl: null, emoji: '🦸' },
  { id: '4', type: 'interest', slug: 'outdoor-play', name: 'Outdoor Play', icon: null, imageUrl: null, emoji: '⚽' },
  { id: '5', type: 'interest', slug: 'arts-crafts', name: 'Arts & Crafts', icon: null, imageUrl: null, emoji: '🎨' },
  { id: '6', type: 'interest', slug: 'collectibles', name: 'Collectibles', icon: null, imageUrl: null, emoji: '⭐' },
];

export function ShopByPassion({ interests }: ShopByPassionProps) {
  const items = interests.length > 0 ? interests : FALLBACK_INTERESTS;

  return (
    <section className="container mx-auto px-4 py-16 md:py-24" aria-labelledby="shop-by-passion-heading">
      <SectionHeader
        titleId="shop-by-passion-heading"
        title="Shop by Passion"
        subtitle="Choose your platform — cars, STEM, collectibles, and more"
        action={
          <Button asChild variant="ghost">
            <Link href="/explore">
              Explore all <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.slice(0, 8).map((item) => (
          <Link
            key={item.id}
            href={`/explore/interest/${item.slug}`}
            className={cn(
              'group relative flex aspect-square flex-col items-center justify-end overflow-hidden rounded-friendly border border-border/60 bg-surface-snow p-4 text-center shadow-soft',
              'transition-all duration-delight ease-delight hover:-translate-y-1 hover:border-joy-300 hover:shadow-lift',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            )}
          >
            {item.imageUrl ? (
              <Image
                src={item.imageUrl}
                alt=""
                fill
                className="object-cover opacity-90 transition-transform duration-gentle group-hover:scale-105"
                sizes="(max-width:768px) 50vw, 25vw"
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-surface-mist to-surface-cloud text-5xl opacity-80" aria-hidden>
                {item.emoji ?? item.icon ?? '✨'}
              </span>
            )}
            <div className="relative z-10 mt-auto w-full rounded-button bg-surface-snow/90 px-2 py-2 backdrop-blur-sm">
              <span className="text-body-sm font-semibold text-surface-ink group-hover:text-joy-700">
                {item.name}
              </span>
            </div>
            <span className="absolute left-3 top-3 rounded-full bg-joy-700 px-2 py-0.5 text-tiny font-medium text-joy-50 opacity-0 transition-opacity group-hover:opacity-100">
              Platform
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
