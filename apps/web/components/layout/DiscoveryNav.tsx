'use client';

import { AllCategoriesMegaMenu } from '@/components/layout/mega-menu/AllCategoriesMegaMenu';
import { CategoryMegaMenu } from '@/components/layout/mega-menu/CategoryMegaMenu';
import type { CategoryNode } from '@/lib/api-types';

export function DiscoveryNav({ categories = [] }: { categories?: CategoryNode[] }) {
  return (
    <nav
      aria-label="Shop discovery"
      className="block border-t border-[#e6d200]/40 bg-[#FFEA00]"
    >
      <div className="mx-auto flex h-11 w-full max-w-[1800px] min-w-0 items-stretch px-3 lg:px-6">
        <div className="mp-scroll-hidden min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="flex h-full min-w-max flex-nowrap items-stretch">
            {/* Primary discovery — mega menu */}
            <div className="flex shrink-0 items-center">
              <AllCategoriesMegaMenu categories={categories} />
            </div>

            {/* Divider */}
            <div className="flex shrink-0 items-center px-1">
              <span className="h-4 w-px bg-[#111827]/15" aria-hidden />
            </div>

            {/* Dynamic Category Nav Items */}
            <div className="flex shrink-0 flex-nowrap items-center">
              {categories.map((category) => (
                <CategoryMegaMenu key={category.id} item={category} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
