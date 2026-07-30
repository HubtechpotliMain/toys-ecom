'use client';

import { useMemo, useState } from 'react';

import { CategoryDestinationCard } from './CategoryDestinationCard';
import styles from './shop-by-category.module.css';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  heading: string;
  subtitle?: string;
  /** Kept for API compatibility — layout is fixed at 2 / 3 / 5 */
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
  // Never leave an empty shelf — fall back to full set for non-matching chips.
  return matched.length > 0 ? matched : categories;
}

/**
 * Desktop 5-col rhythm: Large(2)+1+1+1 then 1+1+Large(2)+1.
 * Tablet 3-col: Large(2)+1 alternating.
 * Mobile 2-col: equal cells (no span).
 */
function isWideCard(index: number): boolean {
  const pos = index % 8;
  return pos === 0 || pos === 6;
}

/**
 * Header + filter chips + asymmetric category grid.
 * CSS-only motion on cards; no Framer Motion.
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
          {visible.map((category, index) => {
            const wide = isWideCard(index);
            return (
              <li
                key={category.id}
                className={`${styles.gridItem}${wide ? ` ${styles.gridItemWide}` : ''}`}
              >
                <CategoryDestinationCard
                  category={category}
                  priority={index < 5}
                  wide={wide}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
