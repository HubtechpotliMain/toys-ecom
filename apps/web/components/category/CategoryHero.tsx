'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import styles from './category-hero.module.css';
import { isOptimizableImageHost } from '@/lib/image-utils';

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
  imageUrl?: string | null;
  subcategories?: CategoryHeroSubcategory[];
  categorySlug: string;
  isFeatured?: boolean;
}

const INITIAL_SHOW = 6;

export function CategoryHero({
  name,
  description,
  productCount,
  imageUrl,
  subcategories = [],
  categorySlug,
  isFeatured = false,
}: CategoryHeroProps) {
  const countLabel = `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'Product' : 'Products'}`;
  const [showAll, setShowAll] = useState(false);

  const visibleSubs = showAll ? subcategories : subcategories.slice(0, INITIAL_SHOW);
  const hasMore = subcategories.length > INITIAL_SHOW;

  return (
    <header className={styles.hero}>
      {imageUrl ? (
        <div className={styles.accent} aria-hidden>
          <Image src={imageUrl} alt="" fill className={styles.accentImage} unoptimized sizes="360px" />
        </div>
      ) : null}

      <div className={styles.row}>
        <div className={styles.copy}>
          {isFeatured ? (
            <p className={styles.badge}>
              <span aria-hidden>★</span> Collection
            </p>
          ) : null}
          <h1 className={styles.title}>{name}</h1>
          <p className={styles.count}>{countLabel}</p>
          {description ? <p className={styles.subtitle}>{description}</p> : null}
        </div>
        <div className={styles.artSpacer} aria-hidden />
      </div>

      {subcategories.length > 0 ? (
        <nav className={styles.shopNowSection} aria-label="Shop by subcategory">
          <p className={styles.shopNowLabel}>SHOP NOW</p>

          <div className={styles.subgrid}>
            {visibleSubs.map((sub) => (
              <Link
                key={sub.id}
                // Subcategory slugs are unique only within their parent
                // category, not globally — linking to `/categories/{sub
                // .slug}` as if it were its own category page always 404'd.
                href={`/categories/${categorySlug}?subcategory=${encodeURIComponent(sub.slug)}`}
                className={styles.subcard}
              >
                <span className={styles.subcardMedia}>
                  {sub.imageUrl ? (
                    <Image
                      src={sub.imageUrl}
                      alt=""
                      fill
                      sizes="(max-width: 767px) 28vw, 120px"
                      className={styles.subcardImage}
                      unoptimized={!isOptimizableImageHost(sub.imageUrl)}
                    />
                  ) : (
                    <span className={styles.subcardPlaceholder} aria-hidden />
                  )}
                </span>
                <span className={styles.subcardName}>{sub.name}</span>
                <span className={styles.subcardCta}>Shop Now</span>
              </Link>
            ))}
          </div>

          {hasMore && (
            <button
              type="button"
              className={styles.showAllBtn}
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
            >
              {showAll ? 'Show Less ▲' : `Show All (${subcategories.length}) ▼`}
            </button>
          )}
        </nav>
      ) : null}
    </header>
  );
}
