import { cn } from '@/lib/utils';

import {
  COLUMN_CLASS,
  DESKTOP_COLUMN_CLASS,
  MOBILE_MAX_VISIBLE,
  TABLET_COLUMN_CLASS,
} from './constants';
import { CategoryDestinationCard } from './CategoryDestinationCard';
import type { HomepageCategoryItem } from './types';

interface ShopByCategoryGridProps {
  categories: HomepageCategoryItem[];
  mobileColumns: number;
  tabletColumns: number;
  desktopColumns: number;
}

export function ShopByCategoryGrid({
  categories,
  mobileColumns,
  tabletColumns,
  desktopColumns,
}: ShopByCategoryGridProps) {
  const mobileClass = COLUMN_CLASS[mobileColumns] ?? COLUMN_CLASS[3];
  const tabletClass = TABLET_COLUMN_CLASS[tabletColumns] ?? TABLET_COLUMN_CLASS[4];
  const desktopClass = DESKTOP_COLUMN_CLASS[desktopColumns] ?? DESKTOP_COLUMN_CLASS[5];

  return (
    <ul
      role="list"
      className={cn(
        'mt-10 grid list-none gap-4 p-0 sm:gap-5',
        mobileClass,
        tabletClass,
        desktopClass,
        // Mobile max 9 — hide 10th+ below lg without empty placeholders
        'max-lg:[&>li:nth-child(n+10)]:hidden',
      )}
    >
      {categories.map((category, index) => (
        <li key={category.id}>
          <CategoryDestinationCard
            category={category}
            priority={index < Math.min(3, MOBILE_MAX_VISIBLE)}
          />
        </li>
      ))}
    </ul>
  );
}
