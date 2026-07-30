'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string;
  /** Kept for API compatibility */
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

type ChipId =
  | 'all'
  | 'trending'
  | 'best'
  | 'stem'
  | 'outdoor'
  | 'dolls'
  | 'building';

const CHIPS: Array<{ id: ChipId; label: string; match: RegExp | null }> = [
  { id: 'all', label: 'All Categories', match: null },
  { id: 'trending', label: 'Trending', match: /trend|popular|hot/i },
  { id: 'best', label: 'Best Sellers', match: /best|seller|top/i },
  { id: 'stem', label: 'STEM', match: /stem|edu|science|robot|learn/i },
  { id: 'outdoor', label: 'Outdoor', match: /outdoor|sport|bike|play.?ground/i },
  { id: 'dolls', label: 'Dolls', match: /doll|plush|soft.?toy|teddy/i },
  { id: 'building', label: 'Building Blocks', match: /build|block|brick|lego|construct/i },
];

function filterCategories(
  categories: HomepageCategoryItem[],
  chipId: ChipId,
): HomepageCategoryItem[] {
  const chip = CHIPS.find((c) => c.id === chipId);
  if (!chip?.match) return categories;

  const matched = categories.filter(
    (c) => chip.match!.test(c.name) || chip.match!.test(c.slug),
  );
  return matched.length > 0 ? matched : categories;
}

/**
 * Header + scrollable chips + responsive category rail/grid + View All.
 */
export function ShopByCategoryGrid({
  categories,
  heading,
  subtitle,
}: ShopByCategoryGridProps) {
  const [active, setActive] = useState<ChipId>('all');

  const visible = useMemo(
    () => filterCategories(categories, active),
    [categories, active],
  );

  return (
    <div>
      <header className={styles.header}>
        <h2 id="shop-by-category-heading" className={styles.heading}>
          {heading}
        </h2>
        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        <div className={styles.platformRule} aria-hidden />

        <div
          className={styles.chipRow}
          role="tablist"
          aria-label="Filter categories"
        >
          {CHIPS.map((chip) => {
            const isActive = active === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`${styles.chip}${isActive ? ` ${styles.chipActive}` : ''}`}
                onClick={() => setActive(chip.id)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </header>

      {visible.length === 0 ? (
        <p className={styles.empty} role="status">
          No categories available right now.
        </p>
      ) : (
        <ul role="list" className={styles.grid}>
          {visible.map((category, index) => (
            <li key={category.id} className={styles.gridItem}>
              <CategoryDestinationCard
                category={category}
                priority={index < 5}
              />
            </li>
          ))}
        </ul>
      )}

      <div className={styles.footer}>
        <div className={styles.footerRule} aria-hidden />
        <Link href="/categories" className={styles.viewAll}>
          View All Categories
          <span className={styles.viewAllArrow} aria-hidden>
            →
          </span>
        </Link>
      </div>
    </div>
  );
}
