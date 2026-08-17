'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Filter, SlidersHorizontal } from 'lucide-react';
import { Button } from '@repo/ui/button';

import { ProductViewToggle } from '@/components/products/ProductViewToggle';
import { FilterDrawer } from '@/components/products/FilterDrawer';
import { SORT_OPTIONS as SHARED_SORT_OPTIONS } from '@/lib/product-sort';
import styles from './plp-toolbar.module.css';

// Category API only supports these 4 sort values today — filtered from the
// shared label vocabulary so wording stays consistent with /products + search
// without claiming backend support (rating/discount sort) that doesn't exist yet.
const CATEGORY_SORT_VALUES = new Set(['newest', 'popular', 'price_asc', 'price_desc']);
const SORT_OPTIONS = SHARED_SORT_OPTIONS.filter((opt) => CATEGORY_SORT_VALUES.has(opt.value));

export interface PlpFacetOptions {
  brands: Array<{ slug: string; name: string }>;
  ages: Array<{ slug: string; name: string }>;
}

interface PlpToolbarProps {
  facets: PlpFacetOptions;
}

function SortFilterControls({
  currentSort,
  activeFilterCount,
  onSort,
  onOpenFilter,
}: {
  currentSort: string;
  activeFilterCount: number;
  onSort: (sort: string) => void;
  onOpenFilter: () => void;
}) {
  return (
    <div className={styles.controls}>
      <label className={styles.sortLabel}>
        <span className={styles.srOnly}>Sort by</span>
        <SlidersHorizontal className={styles.sortIcon} aria-hidden />
        <select
          className={styles.sortSelect}
          value={currentSort}
          onChange={(e) => onSort(e.target.value)}
          aria-label="Sort products"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className={styles.filterBtn}
        onClick={onOpenFilter}
      >
        <Filter className="mr-1.5 h-4 w-4" aria-hidden />
        Filter
        {activeFilterCount > 0 ? (
          <span className={styles.badge}>{activeFilterCount}</span>
        ) : null}
      </Button>

      <ProductViewToggle className={styles.viewToggle} />
    </div>
  );
}

/**
 * Sort + Filter controls for category PLP.
 * Desktop controls for hero slot; sticky mobile bar; single shared filter drawer.
 */
export function PlpToolbar({ facets }: PlpToolbarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filterOpen, setFilterOpen] = useState(false);

  const currentSort = searchParams.get('sort') ?? 'newest';
  // Mirrors FilterSidebar's own activeCount exactly — both surfaces read the
  // same URL params, so the badge here and the one inside the drawer must agree.
  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (searchParams.get('brand')) n += 1;
    if (searchParams.get('age')) n += 1;
    if (searchParams.get('minPrice') || searchParams.get('maxPrice')) n += 1;
    if (searchParams.get('discount')) n += 1;
    if (searchParams.get('inStock')) n += 1;
    return n;
  }, [searchParams]);

  const updateSort = useCallback(
    (sort: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (sort === 'newest') params.delete('sort');
      else params.set('sort', sort);
      params.delete('page');
      const qs = params.toString();
      router.push(qs ? `?${qs}` : '?', { scroll: false });
    },
    [router, searchParams],
  );

  const controls = (
    <SortFilterControls
      currentSort={currentSort}
      activeFilterCount={activeFilterCount}
      onSort={updateSort}
      onOpenFilter={() => setFilterOpen(true)}
    />
  );

  return (
    <>
      <div className={styles.desktopSlot} data-plp-desktop-toolbar>
        {controls}
      </div>
      <div className={styles.mobileSticky}>
        <div className={styles.mobileInner}>{controls}</div>
      </div>
      {/* Same FilterDrawer/FilterSidebar the /products page uses — category
          used to show a completely different mobile filter set (chips, no
          discount/availability/pincode) than its own desktop sidebar. */}
      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        brands={facets.brands}
        ages={facets.ages}
      />
    </>
  );
}
