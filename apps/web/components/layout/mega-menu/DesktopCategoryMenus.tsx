'use client';

import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';
import type { CategoryNode } from '@/lib/api-types';

/**
 * The interactive desktop category bar: the All-Categories panel and one
 * hover mega menu per category. Loaded on demand by CategoryNavigation once
 * the viewport is at least `lg`, so phones never download this module (or
 * the framer-motion it pulls in) and desktops see plain links until it lands.
 */
export function DesktopCategoryMenus({ categories }: { categories: CategoryNode[] }) {
  return (
    <>
      <div className="flex shrink-0 items-center">
        <AllCategoriesMegaMenu categories={categories} />
      </div>
      <div className="flex shrink-0 items-center px-1">
        <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
      </div>
      <div className="flex shrink-0 flex-nowrap items-center">
        {categories.map((category) => (
          <CategoryMegaMenu key={category.id} item={category} />
        ))}
      </div>
    </>
  );
}
