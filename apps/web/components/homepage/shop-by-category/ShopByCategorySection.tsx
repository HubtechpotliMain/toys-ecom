import { SectionHeader } from '@repo/ui/patterns/section-header';

import { ShopByCategoryBackground } from './ShopByCategoryBackground';
import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — admin-driven homepage section (Server Component).
 * Returns null when disabled or when no categories are selected.
 *
 * Presentation: luxury station background + premium spacing.
 * Data / grid / routes: unchanged from admin CMS payload.
 */
export function ShopByCategorySection({ data }: ShopByCategorySectionProps) {
  if (!data?.enabled || data.categories.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className="relative isolate -mt-px overflow-hidden bg-[#eee5d7] pt-16 pb-20 lg:pt-24 lg:pb-[7.5rem]"
    >
      <ShopByCategoryBackground />

      <div className="relative z-10 container mx-auto px-4">
        <SectionHeader
          titleId="shop-by-category-heading"
          title={data.heading}
          subtitle={data.subtitle}
          className="mb-0 [&_h2]:font-extrabold [&_h2]:tracking-[-0.03em] [&_h2]:text-surface-ink [&_p]:mt-4 [&_p]:max-w-[650px] [&_p]:text-muted-foreground"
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
