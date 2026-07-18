import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
}

/**
 * Premium category destination card — CSS-only hover (no Framer).
 * Links to the canonical PLP at `/categories/[slug]`.
 */
export function CategoryDestinationCard({
  category,
  priority = false,
}: CategoryDestinationCardProps) {
  const href = `/categories/${category.slug}`;
  const countLabel =
    category.productCount === 1
      ? '1 product'
      : `${category.productCount} products`;

  return (
    <Link
      href={href}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-card',
        'border border-border/70 bg-surface-snow/92 shadow-soft backdrop-blur-[2px]',
        'transform-gpu transition-[transform,box-shadow] duration-[250ms] ease-out',
        'lg:hover:-translate-y-1 lg:hover:shadow-lift',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
      )}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-surface-mist/40">
        {category.image ? (
          <Image
            src={category.image}
            alt={category.name}
            fill
            sizes="(max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
            className="object-contain p-3 transition-transform duration-[250ms] ease-out group-hover:scale-105"
            loading={priority ? 'eager' : 'lazy'}
            priority={priority}
            placeholder="blur"
            blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMSIgaGVpZ2h0PSIxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmM2Y0ZjYiLz48L3N2Zz4="
          />
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-br from-surface-mist to-surface-cloud"
            aria-hidden
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-comfort">
        <h3 className="text-heading-md text-surface-ink group-hover:text-joy-700">
          {category.name}
        </h3>
        <p className="text-body-sm text-muted-foreground">{countLabel}</p>
      </div>
    </Link>
  );
}
