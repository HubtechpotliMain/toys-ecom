import { cn } from '@/lib/utils';
import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import styles from './shop-by-category.module.css';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — static admin-driven category grid.
 * Uses .inner which mirrors mp-container alignment (same max-width, same
 * padding-inline at each breakpoint) so the section is perfectly aligned
 * with all other homepage sections.
 */
export function ShopByCategorySection({ data }: ShopByCategorySectionProps) {
  if (!data?.enabled || data.categories.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className={cn(styles.section, data.padding, data.background)}
    >
      <div className={styles.inner}>
        <ShopByCategoryGrid
          categories={data.categories}
          heading={data.heading}
          subtitle={data.subtitle}
          maxCategories={data.maxCategories}
          mobileColumns={data.mobileColumns}
          tabletColumns={data.tabletColumns}
          desktopColumns={data.desktopColumns}
        />
      </div>
    </section>
  );
}
