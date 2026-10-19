import type { Category } from '@/lib/api-types';
import { CategoryEditorialGrid } from '@/components/homepage/shop-by-category/CategoryEditorialGrid';

interface CategoryGridProps {
  categories: Category[];
}

/**
 * /categories grid. Same editorial tiles as the homepage; the API order is
 * kept, the first category is featured, and every category stays visible.
 */
export function CategoryGrid({ categories }: CategoryGridProps) {
  if (categories.length === 0) return null;

  return (
    <CategoryEditorialGrid
      priorityFeatured
      categories={categories.map((category, index) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        image: category.imageUrl,
        productCount: category.productCount ?? 0,
        sortOrder: index,
      }))}
    />
  );
}
