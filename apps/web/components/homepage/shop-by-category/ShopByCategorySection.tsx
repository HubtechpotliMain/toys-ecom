import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import styles from './shop-by-category.module.css';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — compact, admin-driven marketplace destinations.
 */
export function ShopByCategorySection({ data }: ShopByCategorySectionProps) {
  if (!data?.enabled || data.categories.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className={styles.section}
    >
      <div className={styles.inner}>
        <ShopByCategoryGrid
          categories={data.categories}
          heading={data.heading}
          mobileColumns={data.mobileColumns}
          tabletColumns={data.tabletColumns}
          desktopColumns={data.desktopColumns}
        />
      </div>
    </section>
  );
}
