import { ShopByCategoryBackground } from './ShopByCategoryBackground';
import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import styles from './shop-by-category.module.css';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — admin-driven homepage section.
 * Station backdrop stays subtle; category cards carry the focus.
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
      <ShopByCategoryBackground />

      <div className={styles.inner}>
        <ShopByCategoryGrid
          categories={data.categories}
          heading={data.heading}
          subtitle={
            data.subtitle ||
            'Explore every platform of imagination.\nDiscover toys curated for every age, interest and adventure.'
          }
          mobileColumns={data.mobileColumns}
          tabletColumns={data.tabletColumns}
          desktopColumns={data.desktopColumns}
        />
      </div>
    </section>
  );
}
