'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import styles from './category-hero.module.css';

export interface CategoryHeroSubcategory {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

interface CategoryHeroProps {
  name: string;
  description?: string | null;
  productCount: number;
  subcategories?: CategoryHeroSubcategory[];
  categorySlug: string;
  isFeatured?: boolean;
}

/**
 * Category page header — title, one-line description, and a horizontal
 * subcategory chip rail.
 *
 * It previously rendered a "SHOP NOW" grid of 88px image cards plus a
 * full-width dashed "Show All (43)" button, which on a phone pushed the first
 * product row roughly a full viewport below the fold: the shopper had to
 * scroll past a decorative block before seeing a single product. Subcategory
 * refinement is a filter, so it now reads as one line of chips — the same
 * navigation, a fraction of the vertical cost, and the active chip reflects
 * the `?subcategory=` currently applied.
 */
export function CategoryHero({
  name,
  description,
  productCount,
  subcategories = [],
  categorySlug,
  isFeatured = false,
}: CategoryHeroProps) {
  const searchParams = useSearchParams();
  const activeSub = searchParams.get('subcategory');
  const countLabel = `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'product' : 'products'}`;

  // Preserve every other filter/sort param when switching subcategory —
  // dropping them would silently reset the shopper's brand/price refinement.
  const hrefFor = (slug: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) params.set('subcategory', slug);
    else params.delete('subcategory');
    params.delete('page');
    const qs = params.toString();
    return qs ? `/categories/${categorySlug}?${qs}` : `/categories/${categorySlug}`;
  };

  return (
    <header className={styles.hero}>
      <div className={styles.copy}>
        {isFeatured ? (
          <p className={styles.badge}>
            <span aria-hidden>★</span> Collection
          </p>
        ) : null}
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{name}</h1>
          <p className={styles.count}>{countLabel}</p>
        </div>
        {description ? <p className={styles.subtitle}>{description}</p> : null}
      </div>

      {subcategories.length > 0 ? (
        <nav className={styles.chipRail} aria-label="Filter by subcategory">
          <Link
            href={hrefFor(null)}
            aria-current={activeSub ? undefined : 'page'}
            className={activeSub ? styles.chip : `${styles.chip} ${styles.chipActive}`}
          >
            All
          </Link>
          {subcategories.map((sub) => {
            const active = activeSub === sub.slug;
            return (
              <Link
                key={sub.id}
                // Subcategory slugs are unique only within their parent
                // category, not globally — linking to `/categories/{sub.slug}`
                // as if it were its own category page always 404'd.
                href={hrefFor(sub.slug)}
                aria-current={active ? 'page' : undefined}
                className={active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
              >
                {sub.name}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}
