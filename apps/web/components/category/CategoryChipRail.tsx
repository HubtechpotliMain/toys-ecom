import Link from 'next/link';

import styles from './category-hero.module.css';

export interface CategoryChipRailSubcategory {
  id: string;
  name: string;
  slug: string;
}

interface CategoryChipRailProps {
  categorySlug: string;
  subcategories: CategoryChipRailSubcategory[];
  /** Lower-cased slug of the subcategory this page is for, if any. */
  activeSub: string | null;
  /** Refinements to carry across (brand, price, sort…), without `?`. */
  query: string;
}

/**
 * The subcategory chip links. Hook-free so the same markup renders on the
 * server (cached category pages, where there is no query to carry) and in
 * CategoryChipRailClient (which adds the shopper's current refinements).
 */
export function CategoryChipRail({ categorySlug, subcategories, activeSub, query }: CategoryChipRailProps) {
  const hrefFor = (slug: string | null) => {
    const base = slug ? `/categories/${categorySlug}/${slug.toLowerCase()}` : `/categories/${categorySlug}`;
    return query ? `${base}?${query}` : base;
  };

  return (
    <nav className={styles.chipRail} aria-label="Browse subcategories">
      <Link
        href={hrefFor(null)}
        aria-current={activeSub ? undefined : 'page'}
        className={activeSub ? styles.chip : `${styles.chip} ${styles.chipActive}`}
      >
        All
      </Link>
      {subcategories.map((sub) => {
        const active = activeSub === sub.slug.toLowerCase();
        return (
          <Link
            key={sub.id}
            href={hrefFor(sub.slug)}
            aria-current={active ? 'page' : undefined}
            className={active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
          >
            {sub.name}
          </Link>
        );
      })}
    </nav>
  );
}
