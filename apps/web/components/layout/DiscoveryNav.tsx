'use client';

import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';
import type { CategoryNode } from '@/lib/api-types';

export function DiscoveryNav({ categories = [] }: { categories?: CategoryNode[] }) {
  return (
    <nav
      aria-label="Shop discovery"
      className="hidden lg:block border-t border-[#e6d200]/40 bg-[#FFEA00]"
    >
      <div className="mx-auto flex h-11 max-w-[1800px] items-stretch px-3 lg:px-6">
        {/* Primary discovery — mega menu */}
        <div className="flex shrink-0 items-center">
          <AllCategoriesMegaMenu />
        </div>

        {/* Divider */}
        <div className="flex shrink-0 items-center px-1">
          <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
        </div>

        {/* Dynamic Category Nav Items */}
        <div className="flex flex-1 flex-nowrap items-center overflow-hidden">
          {categories.map((category) => (
            <CategoryMegaMenu key={category.id} item={category} />
          ))}
        </div>
      </div>
    </nav>
  );
}
