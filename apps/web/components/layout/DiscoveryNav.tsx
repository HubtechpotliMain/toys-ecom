'use client';

import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '@/lib/api';
import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';

/**
 * Yellow discovery navigation bar — desktop only.
 * Replaces the old min-w-max category scroller with a dynamic category list
 * fetching top-level categories and rendering them as mega menus.
 */
export function DiscoveryNav() {
  const { data: categories = [] } = useQuery({
    queryKey: ['nav', 'categoryTree'],
    queryFn: async () => {
      const res = await catalogApi.getCategoryTree();
      return res.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });

  return (
    <nav
      aria-label="Shop discovery"
      className="hidden lg:block border-t border-[#e6d200]/40 bg-[#FFEA00]"
    >
      <div className="mx-auto flex min-h-[44px] max-w-[1800px] items-stretch px-3 lg:px-6">
        {/* Primary discovery — mega menu */}
        <div className="flex shrink-0 items-center">
          <AllCategoriesMegaMenu />
        </div>

        {/* Divider */}
        <div className="flex shrink-0 items-center px-1">
          <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
        </div>

        {/* Dynamic Category Nav Items */}
        <div className="flex flex-1 flex-wrap items-center">
          {categories.map((category) => (
            <CategoryMegaMenu key={category.id} item={category} />
          ))}
        </div>
      </div>
    </nav>
  );
}
