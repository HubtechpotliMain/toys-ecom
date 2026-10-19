import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './category-destination-card.module.css';
import type { HomepageCategoryItem } from './types';

interface CategoryEditorialGridProps {
  categories: HomepageCategoryItem[];
  /** Eagerly load the featured image (only when the grid is above the fold). */
  priorityFeatured?: boolean;
}

/**
 * Shared by the homepage section and /categories. The first category in the
 * existing merchandising order becomes the featured tile; every other
 * category renders as a standard tile, so nothing is hidden.
 */
export function CategoryEditorialGrid({
  categories,
  priorityFeatured = false,
}: CategoryEditorialGridProps) {
  return (
    <ul role="list" className={styles.grid}>
      {categories.map((category, index) => {
        const featured = index === 0;
        return (
          <li
            key={category.id}
            className={featured ? `${styles.item} ${styles.itemFeatured}` : styles.item}
          >
            <CategoryDestinationCard
              category={category}
              variant={featured ? 'featured' : 'standard'}
              priority={featured && priorityFeatured}
            />
          </li>
        );
      })}
    </ul>
  );
}
