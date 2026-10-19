import Image from 'next/image';
import Link from 'next/link';

import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';
import { isOptimizableImageHost } from '@/lib/image-utils';

export type CategoryCardVariant = 'featured' | 'standard';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  variant?: CategoryCardVariant;
  priority?: boolean;
}

/** Title Case for display */
export function formatCategoryLabel(name: string): string {
  const small = new Set(['and', 'or', 'of', 'the', 'a', 'an']);
  const acronyms = new Set(['stem', 'rc', 'diy', 'lego', 'faq']);
  return name
    .trim()
    .split(/\s+/)
    .map((word, i) => {
      if (word === '&') return '&';
      const lower = word.toLowerCase();
      if (acronyms.has(lower)) return lower.toUpperCase();
      if (i > 0 && small.has(lower)) return lower;
      if (/^[A-Z0-9]{2,}$/.test(word)) return word.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/** Empty string when the count is missing or zero — never show a misleading "0 Products". */
function formatProductCount(count: number | undefined): string {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 1) return '';
  const n = Math.floor(count);
  return `${n.toLocaleString('en-IN')} ${n === 1 ? 'Product' : 'Products'}`;
}

const FEATURED_SIZES = '(max-width: 640px) 100vw, (max-width: 1024px) 100vw, 50vw';
const STANDARD_SIZES = '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw';

/** Entire card is one link; keyboard focus mirrors pointer treatment. */
export function CategoryDestinationCard({
  category,
  variant = 'standard',
  priority = false,
}: CategoryDestinationCardProps) {
  const label = formatCategoryLabel(category.name);
  const countLabel = formatProductCount(category.productCount);
  const featured = variant === 'featured';

  const media = category.image ? (
    <Image
      src={category.image}
      alt={label}
      fill
      sizes={featured ? FEATURED_SIZES : STANDARD_SIZES}
      className={styles.image}
      loading={priority ? 'eager' : 'lazy'}
      priority={priority}
      unoptimized={!isOptimizableImageHost(category.image)}
    />
  ) : (
    <div className={styles.imagePlaceholder} aria-hidden />
  );

  return (
    <Link
      href={`/categories/${category.slug}`}
      aria-label={countLabel ? `Shop ${label} — ${countLabel}` : `Shop ${label}`}
      className={featured ? `${styles.card} ${styles.featured}` : styles.card}
    >
      <div className={styles.media}>{media}</div>
      <div className={styles.body}>
        <span className={styles.meta}>
          <span className={styles.title}>{label}</span>
          {countLabel ? <span className={styles.count}>{countLabel}</span> : null}
        </span>
        <span className={styles.arrow} aria-hidden>
          →
        </span>
      </div>
    </Link>
  );
}
