import type { HomepageCategoryItem, ShopByCategoryPayload } from '@/lib/api-types';

export type { HomepageCategoryItem, ShopByCategoryPayload };

export interface ShopByCategorySectionProps {
  data: ShopByCategoryPayload | null | undefined;
}
