import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
  /** Editorial accent — slightly larger media presence */
  featured?: boolean;
}

/** Title Case for display — keeps & / and small connectors readable. */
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

function ArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M6 3.5 10.5 8 6 12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Uniform category media: fixed-height stage, contain + 20px padding,
 * warm ivory canvas so every card reads with equal visual weight.
 */
function CategoryMedia({
  src,
  priority,
}: {
  src: string | null | undefined;
  priority: boolean;
}) {
  return (
    <div className={styles.imageWrap}>
      <div className={styles.imageStage}>
        {src ? (
          <Image
            src={src}
            alt=""
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1440px) 28vw, 320px"
            className={styles.image}
            loading={priority ? 'eager' : 'lazy'}
            priority={priority}
            placeholder="blur"
            blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMSIgaGVpZ2h0PSIxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmY2ZiZjgiLz48L3N2Zz4="
          />
        ) : (
          <div className={styles.imagePlaceholder} aria-hidden />
        )}
      </div>
    </div>
  );
}

/**
 * Entire card is one link — focus-visible mirrors hover.
 * Featured only widens the card; media height matches siblings.
 */
export function CategoryDestinationCard({
  category,
  priority = false,
  featured = false,
}: CategoryDestinationCardProps) {
  const href = `/categories/${category.slug}`;
  const label = formatCategoryLabel(category.name);

  return (
    <Link
      href={href}
      aria-label={`Explore ${label} collection`}
      className={cn(styles.card, featured && styles.featured)}
    >
      <CategoryMedia src={category.image} priority={priority} />

      <div className={styles.body}>
        <h3 className={styles.title}>{label}</h3>
        <div className={styles.ctaRow}>
          <p className={styles.cta}>Explore Collection</p>
          <span className={styles.arrow} aria-hidden>
            <ArrowIcon />
          </span>
        </div>
      </div>
    </Link>
  );
}
