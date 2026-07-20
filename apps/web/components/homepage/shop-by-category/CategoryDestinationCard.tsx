import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import styles from './category-destination-card.module.css';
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
  const showCount = category.productCount > 0;
  const countLabel =
    category.productCount === 1
      ? '1 Product'
      : `${category.productCount} Products`;

  return (
    <Link
      href={href}
      className={cn(
        styles.card,
        'group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
      )}
    >
      <div className={styles.imageWell}>
        {category.image ? (
          <Image
            src={category.image}
            alt={category.name}
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className={styles.image}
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
      <div className={styles.body}>
        <h3
          className={cn(
            'text-heading-md text-surface-ink transition-colors duration-300 ease-out lg:group-hover:text-joy-700 lg:group-focus-visible:text-joy-700',
          )}
        >
          {category.name}
        </h3>
        {showCount ? (
          <p className="text-body-sm text-muted-foreground">{countLabel}</p>
        ) : null}
      </div>
    </Link>
  );
}
