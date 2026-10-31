import { Suspense } from 'react';

import { CategoryChipRail } from './CategoryChipRail';
import { CategoryChipRailClient } from './CategoryChipRailClient';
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
  /** Slug of the subcategory this page is for, when on a subcategory URL. */
  activeSubcategorySlug?: string | null;
  isFeatured?: boolean;
}

/**
 * Category page header — title, one-line description, and a horizontal
 * subcategory chip rail.
 *
 * Subcategories are destinations with their own URL
 * (`/categories/{category}/{subcategory}`), so the chips are real links to
 * those paths — crawlable, shareable, and each with its own title, H1 and
 * canonical. Brand/price/sort refinements the shopper has applied are carried
 * across in the query string so switching subcategory never resets them.
 *
 * A server component: the H1 and description must be in the HTML of a cached
 * category page, which cannot read the query string. Only the chip rail reads
 * it, behind a Suspense boundary whose fallback is the same links without a
 * query.
 */
export function CategoryHero({
  name,
  description,
  productCount,
  subcategories = [],
  categorySlug,
  activeSubcategorySlug = null,
  isFeatured = false,
}: CategoryHeroProps) {
  const activeSub = activeSubcategorySlug?.toLowerCase() ?? null;
  const countLabel = `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'product' : 'products'}`;
  const rail = { categorySlug, subcategories, activeSub };

  return (
    <header className={styles.hero}>
      <div className={styles.copy}>
        {isFeatured ? (
          <p className={styles.badge}>
            <span aria-hidden>★</span> Collection
          </p>
        ) : null}
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{name.trim()}</h1>
          <p className={styles.count}>{countLabel}</p>
        </div>
        {description ? <p className={styles.subtitle}>{description}</p> : null}
      </div>

      {subcategories.length > 0 ? (
        <Suspense fallback={<CategoryChipRail {...rail} query="" />}>
          <CategoryChipRailClient {...rail} />
        </Suspense>
      ) : null}
    </header>
  );
}
