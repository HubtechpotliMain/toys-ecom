import Link from 'next/link';

import { CategoryCarousel } from './CategoryCarousel';
import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

const clampColumns = (value: number, fallback: number) =>
  Number.isFinite(value) && value > 0 ? Math.round(value) : fallback;

/**
 * Centered heading + admin-configurable responsive category carousel + View All.
 * Column counts come straight from the homepage admin's Shop by Category settings.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  mobileColumns,
  tabletColumns,
  desktopColumns,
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
        <CategoryCarousel
          mobileColumns={clampColumns(mobileColumns, 4)}
          tabletColumns={clampColumns(tabletColumns, 4)}
          desktopColumns={clampColumns(desktopColumns, 6)}
        >
          {visible.map((category, index) => (
            <li key={category.id} className={styles.gridItem}>
              <CategoryDestinationCard category={category} priority={index < 4} />
            </li>
          ))}
        </CategoryCarousel>
      )}
    </div>
  );
}
