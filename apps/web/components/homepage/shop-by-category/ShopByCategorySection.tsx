import { ShopByCategoryBackground } from './ShopByCategoryBackground';
import { ShopByCategoryGrid } from './ShopByCategoryGrid';
import type { ShopByCategorySectionProps } from './types';

/**
 * Shop by Category — admin-driven homepage section (Server Component shell).
 * Returns null when disabled or when no categories are selected.
 *
 * Background: unchanged station artwork.
 * Grid + cards: client gallery with Framer entrance (ShopByCategoryGrid).
 */
export function ShopByCategorySection({ data }: ShopByCategorySectionProps) {
  if (!data?.enabled || data.categories.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className="relative isolate -mt-px overflow-hidden bg-[#eee5d7] pt-16 pb-24 lg:pt-24 lg:pb-24"
    >
      <ShopByCategoryBackground />

      <div className="relative z-10 container mx-auto px-4 pt-12 lg:pt-12">
        <ShopByCategoryGrid
          categories={data.categories}
          heading={data.heading}
          subtitle={data.subtitle}
          mobileColumns={data.mobileColumns}
          tabletColumns={data.tabletColumns}
          desktopColumns={data.desktopColumns}
        />
      </div>
    </section>
  );
}
