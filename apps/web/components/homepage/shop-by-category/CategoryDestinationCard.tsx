import Image from 'next/image';
import Link from 'next/link';

import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryDestinationCardProps {
  category: HomepageCategoryItem;
  priority?: boolean;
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

function formatProductCount(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${n.toLocaleString('en-IN')} ${n === 1 ? 'Product' : 'Products'}`;
}

function CategoryMedia({
  src,
  priority,
  label,
}: {
  src: string | null | undefined;
  priority: boolean;
  label: string;
}) {
  return (
    <div className={styles.imageWrap}>
      <div className={styles.imageStage}>
        {src ? (
          <Image
            src={src}
            alt=""
            fill
            sizes="(max-width: 767px) 84vw, (max-width: 1023px) 50vw, (max-width: 1440px) 32vw, 400px"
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
      <div className={styles.imageShade} aria-hidden />
      <h3 className={styles.imageTitle}>{label}</h3>
    </div>
  );
}

/**
 * Entire card is one link; keyboard focus mirrors the pointer treatment.
 */
export function CategoryDestinationCard({
  category,
  priority = false,
}: CategoryDestinationCardProps) {
  const href = `/categories/${category.slug}`;
  const label = formatCategoryLabel(category.name);
  const countLabel = formatProductCount(category.productCount ?? 0);

  return (
    <Link
      href={href}
      aria-label={`Shop ${label} — ${countLabel}`}
      className={styles.card}
    >
      <CategoryMedia src={category.image} priority={priority} label={label} />

      <div className={styles.body}>
        <p className={styles.meta}>
          <span className={styles.footerTitle}>{label}</span>
          <span className={styles.separator} aria-hidden>
            |
          </span>
          <span>{countLabel}</span>
        </p>
        <p className={styles.cta}>Shop Now</p>
      </div>
    </Link>
  );
}
