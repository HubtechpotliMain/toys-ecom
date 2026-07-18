import { SectionHeader } from '@repo/ui/patterns/section-header';

import { cn } from '@/lib/utils';

import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — admin-driven homepage section (Server Component).
 * Returns null when disabled or when no categories are selected.
 */
export function ShopByCategorySection({ data }: ShopByCategorySectionProps) {
  if (!data?.enabled || data.categories.length === 0) {
    return null;
  }

  const padding = data.padding || 'py-16 md:py-24';
  const background = data.background || 'bg-background';

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className={cn(background, padding)}
    >
      <div className="container mx-auto px-4">
        <SectionHeader
          titleId="shop-by-category-heading"
          title={data.heading}
          subtitle={data.subtitle}
        />
        <ShopByCategoryGrid
          categories={data.categories}
          mobileColumns={data.mobileColumns}
          tabletColumns={data.tabletColumns}
          desktopColumns={data.desktopColumns}
        />
      </div>
    </section>
  );
}
