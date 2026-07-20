import { cn } from '@/lib/utils';

import { MOBILE_MAX_VISIBLE } from './constants';
import { CategoryDestinationCard } from './CategoryDestinationCard';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  /** Kept for API compatibility — presentation grid is fixed at 2 / 3 / 5 */
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

export function ShopByCategoryGrid({
  categories,
  mobileColumns: _mobileColumns,
  tabletColumns: _tabletColumns,
  desktopColumns: _desktopColumns,
}: ShopByCategoryGridProps) {
  return (
    <ul
      role="list"
      className={cn(
        'mt-16 grid list-none auto-rows-fr grid-cols-2 gap-8 p-0 md:grid-cols-3 lg:grid-cols-5',
        // Mobile max 9 — hide 10th+ below lg without empty placeholders
        'max-lg:[&>li:nth-child(n+10)]:hidden',
      )}
    >
      {categories.map((category, index) => (
        <li key={category.id} className="h-full">
          <CategoryDestinationCard
            category={category}
            priority={index < Math.min(3, MOBILE_MAX_VISIBLE)}
          />
        </li>
      ))}
    </ul>
  );
}
