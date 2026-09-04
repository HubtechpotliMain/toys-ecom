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
  const searchParams = useSearchParams();
  const activeSub = activeSubcategorySlug?.toLowerCase() ?? null;
  const countLabel = `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'product' : 'products'}`;

  const hrefFor = (slug: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('subcategory');
    params.delete('page');
    const qs = params.toString();
    const base = slug ? `/categories/${categorySlug}/${slug.toLowerCase()}` : `/categories/${categorySlug}`;
    return qs ? `${base}?${qs}` : base;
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
          <h1 className={styles.title}>{name.trim()}</h1>
          <p className={styles.count}>{countLabel}</p>
        </div>
        {description ? <p className={styles.subtitle}>{description}</p> : null}
      </div>

      {subcategories.length > 0 ? (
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
      ) : null}
    </header>
  );
}
