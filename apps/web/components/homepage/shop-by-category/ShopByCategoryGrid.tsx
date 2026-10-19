import Link from 'next/link';
import { CategoryCircleRow } from './CategoryCircleRow';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string | null;
  maxCategories?: number;
}

/** The untouched admin default subtitle is swapped for the shorter storefront line. */
const GENERIC_SUBTITLE = 'choose your next destination and discover toys for every imagination.';
const DEFAULT_SUBTITLE = 'Find their next favourite toy.';

/**
 * Shop by Category — compact header + circular category row.
 * Heading and subtitle stay admin-editable.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  subtitle,
  maxCategories = 10,
}: ShopByCategoryGridProps) {
  const visible = categories.slice(0, maxCategories);
  const title = heading?.trim() || 'Shop by Category';
  const copy =
    !subtitle || subtitle.trim().toLowerCase() === GENERIC_SUBTITLE ? DEFAULT_SUBTITLE : subtitle;
  const split = title.lastIndexOf(' ');

  return (
    <div>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>Explore our collection</p>
          <h2 id="shop-by-category-heading" className={`${styles.heading} ${styles.headingCompact}`}>
            {split > 0 ? (
              <>
                {title.slice(0, split)}{' '}
                <span className={styles.accent}>{title.slice(split + 1)}</span>
              </>
            ) : (
              title
            )}
          </h2>
          <p className={styles.subtitle}>{copy}</p>
        </div>

        <svg
          className={styles.doodle}
          viewBox="0 0 120 56"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M4 50 C 30 50, 38 18, 70 24"
            stroke="#e69500"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="2 6"
          />
          <path d="M70 24 L112 6 L96 40 L86 28 Z" fill="#ffd400" stroke="#e69500" strokeWidth="2" strokeLinejoin="round" />
          <path d="M86 28 L112 6" stroke="#e69500" strokeWidth="2" strokeLinecap="round" />
        </svg>

        <Link href="/categories" className={styles.viewAll}>
          View all categories
          <span className={styles.viewAllArrow} aria-hidden>
            →
          </span>
        </Link>
      </header>

      {visible.length === 0 ? (
        <p className={styles.empty} role="status">
          No categories available right now.
        </p>
      ) : (
        <CategoryCircleRow categories={visible} />
      )}
    </div>
  );
}
