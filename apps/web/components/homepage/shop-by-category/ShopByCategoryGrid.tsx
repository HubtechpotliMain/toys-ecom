import Link from 'next/link';

import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  /** Unused — kept for API compatibility with existing CMS data shape */
  mobileColumns?: number;
  tabletColumns?: number;
  desktopColumns?: number;
}

/**
 * Shop by Category — static CSS Grid.
 *
 * ALL admin-selected categories are rendered directly on the page.
 * No carousel. No horizontal scrolling. No hidden content.
 *
 * Desktop  → 5 columns
 * Tablet   → 3–4 columns
 * Mobile   → 3 columns
 *
 * Rows grow vertically as needed (grid-auto-rows).
 */
export function ShopByCategoryGrid({
  categories,
  heading,
}: ShopByCategoryGridProps) {
  const visible = categories.slice(0, 24);

  return (
    <div>
      <header className={styles.header}>
        <h2 id="shop-by-category-heading" className={styles.heading}>
          {heading}
        </h2>
        <Link href="/categories" className={styles.viewAll}>
          View All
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
        <ul role="list" className={styles.staticGrid}>
          {visible.map((category, index) => (
            <li key={category.id} className={styles.staticGridItem}>
              <CategoryDestinationCard category={category} priority={index < 5} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
