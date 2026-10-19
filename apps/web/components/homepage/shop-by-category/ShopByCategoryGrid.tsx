import Link from 'next/link';
import { CategoryEditorialGrid } from './CategoryEditorialGrid';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string | null;
  maxCategories?: number;
  featuredImage?: string | null;
}

/** Admin defaults that get the editorial copy instead of the generic wording. */
const GENERIC_HEADING = 'shop by category';
const GENERIC_SUBTITLE = 'choose your next destination and discover toys for every imagination.';

const EDITORIAL_HEADING = 'A World of Wonder';
const EDITORIAL_SUBTITLE = 'From little discoveries to big adventures.';

/**
 * Shop by Category — editorial header + featured/standard grid.
 * Heading and subtitle stay admin-editable; only the untouched defaults are
 * swapped for the editorial wording.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  subtitle,
  maxCategories = 10,
  featuredImage,
}: ShopByCategoryGridProps) {
  const visible = categories.slice(0, maxCategories);
  const title =
    !heading || heading.trim().toLowerCase() === GENERIC_HEADING ? EDITORIAL_HEADING : heading;
  const copy =
    !subtitle || subtitle.trim().toLowerCase() === GENERIC_SUBTITLE ? EDITORIAL_SUBTITLE : subtitle;

  return (
    <div>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>Find their next favourite</p>
          <h2 id="shop-by-category-heading" className={styles.heading}>
            {title.includes(' ') ? (
              <>
                {title.slice(0, title.lastIndexOf(' '))}{' '}
                <span className={styles.accent}>{title.slice(title.lastIndexOf(' ') + 1)}</span>
              </>
            ) : (
              title
            )}
          </h2>
          <p className={styles.subtitle}>{copy}</p>
        </div>
        <Link href="/categories" className={styles.viewAll}>
          Explore all categories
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
        /* Never `priority`: the grid sits below the hero and preloading its
           images competed with the LCP image (see git history). */
        <CategoryEditorialGrid categories={visible} featuredImage={featuredImage} />
      )}
    </div>
  );
}
