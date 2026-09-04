import Link from 'next/link';
import { cn } from '@/lib/utils';
import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string | null;
  maxCategories?: number;
  mobileColumns?: number;
  tabletColumns?: number;
  desktopColumns?: number;
}

/**
 * Shop by Category — static CSS Grid.
 * Dynamically styled using CSS custom properties for columns.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  subtitle,
  maxCategories = 10,
  mobileColumns = 2,
  tabletColumns = 4,
  desktopColumns = 5,
}: ShopByCategoryGridProps) {
  const visible = categories.slice(0, maxCategories);

  return (
    <div>
      <header className={styles.header}>
        <div className="flex flex-col gap-1">
          <h2 id="shop-by-category-heading" className={styles.heading}>
            {heading}
          </h2>
          {subtitle && (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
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
        <ul
          role="list"
          className={styles.staticGrid}
          style={
            {
              '--cols-mobile': mobileColumns,
              '--cols-tablet': tabletColumns,
              '--cols-desktop': desktopColumns,
            } as React.CSSProperties
          }
        >
          {visible.map((category, index) => (
            <li key={category.id} className={styles.staticGridItem}>
              {/* Never `priority`: that preloads the tile ahead of the hero. On a
                  phone this whole grid sits below the hero, so six preloaded
                  tiles competed with the LCP image for bandwidth (confirmed:
                  18 <link rel=preload as=image> on the live homepage). Lazy
                  images near the viewport still load immediately. */}
              <CategoryDestinationCard category={category} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
