import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
  /** Spans 2 columns in the asymmetric desktop grid */
  wide?: boolean;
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

/** Station-board chevron — single stroke, premium not playful. */
function StationArrow() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M5 2.5 9.5 7 5 11.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Tiny platform / rail mark beside Explore. */
function RailMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path
        d="M1.5 8.5h9M3 8.5V4.2c0-.4.3-.7.7-.7h4.6c.4 0 .7.3.7.7v4.3"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.25 3.5h3.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CategoryMedia({
  src,
  priority,
}: {
  src: string | null | undefined;
  priority: boolean;
}) {
  return (
    <div className={styles.imageWrap}>
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes="(max-width: 767px) 50vw, (max-width: 1023px) 40vw, (max-width: 1440px) 36vw, 420px"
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
  );
}

/**
 * Entire card is one link — focus-visible mirrors hover.
 * Media is full-bleed to the top and sides; only the caption has padding.
 */
export function CategoryDestinationCard({
  category,
  priority = false,
  wide = false,
}: CategoryDestinationCardProps) {
  const href = `/categories/${category.slug}`;
  const label = formatCategoryLabel(category.name);

  return (
    <Link
      href={href}
      aria-label={`Explore ${label} collection`}
      className={cn(styles.card, wide && styles.cardWide)}
    >
      <CategoryMedia src={category.image} priority={priority} />

      <div className={styles.body}>
        <h3 className={styles.title}>{label}</h3>
        <div className={styles.ctaRow}>
          <span className={styles.railMark} aria-hidden>
            <RailMark />
          </span>
          <p className={styles.cta}>Explore Collection</p>
          <span className={styles.arrow} aria-hidden>
            <StationArrow />
          </span>
          <span className={`${styles.arrow} ${styles.arrowDouble}`} aria-hidden>
            <StationArrow />
          </span>
        </div>
      </div>
    </Link>
  );
}
