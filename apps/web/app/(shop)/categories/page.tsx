import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { catalogApi } from '@/lib/api';
import type { Category } from '@/lib/api-types';
import { PageHeader } from '@/components/common/PageHeader';
import { CategoryGrid } from '@/components/home/CategoryGrid';
import { EmptyState } from '@/components/common/EmptyState';

export const metadata: Metadata = {
  title: 'Categories',
  description: 'Browse toys by category — action figures, building blocks, and more.',
};

export default async function CategoriesPage() {
  let categories: Category[] = [];  try {
    const res = await catalogApi.getCategories();
    categories = res.data ?? [];
  } catch {
    categories = [];
  }

  return (
    <ShopContainer>
      <PageHeader title="Categories" description="Find the perfect toy by category" />
      {categories.length > 0 ? (
        <CategoryGrid categories={categories} />
      ) : (
        <EmptyState title="No categories available" />
      )}
    </ShopContainer>
  );
}
