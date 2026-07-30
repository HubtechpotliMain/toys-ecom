import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
}

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M6.75 3.75 12 9l-5.25 5.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Entire card is one link — keyboard focus mirrors hover styles via :focus-visible.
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
      aria-label={`Shop ${category.name}${showCount ? `, ${countLabel}` : ''}`}
      className={cn(styles.card)}
    >
      <div className={styles.imageWrap}>
        <div className={styles.imageStage}>
          {category.image ? (
            <Image
              src={category.image}
              alt=""
              fill
              sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 20vw"
              className={styles.image}
              loading={priority ? 'eager' : 'lazy'}
              priority={priority}
              placeholder="blur"
              blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMSIgaGVpZ2h0PSIxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmNWY1ZjUiLz48L3N2Zz4="
            />
          ) : (
            <div className={styles.imagePlaceholder} aria-hidden />
          )}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.text}>
          <h3 className={styles.title}>{category.name}</h3>
          {showCount ? <p className={styles.count}>{countLabel}</p> : null}
        </div>
        <span className={styles.arrow} aria-hidden>
          <ArrowIcon />
        </span>
      </div>
    </Link>
  );
}
