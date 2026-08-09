import Link from 'next/link';

import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  /** Kept for API compatibility */
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

/**
 * Centered heading + responsive campaign-card rail/grid + View All.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
}: ShopByCategoryGridProps) {
  const visible = categories.slice(0, 10);

  return (
    <div>
      <header className={styles.header}>
        <h2 id="shop-by-category-heading" className={styles.heading}>
          {heading}
        </h2>
      </header>

      {visible.length === 0 ? (
        <p className={styles.empty} role="status">
          No categories available right now.
        </p>
      ) : (
        <ul role="list" className={styles.grid}>
          {visible.map((category) => (
            <li key={category.id} className={styles.gridItem}>
              <CategoryDestinationCard category={category} />
            </li>
          ))}
        </ul>
      )}

      <div className={styles.footer}>
        <Link href="/categories" className={styles.viewAll}>
          View All Categories
          <span className={styles.viewAllArrow} aria-hidden>
            →
          </span>
        </Link>
      </div>
    </div>
  );
}
