import { ShopContainer } from '@/components/layout/ShopContainer';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo-engine';
import { catalogApi } from '@/lib/api';
import type { Category } from '@/lib/api-types';
import { CategoryGrid } from '@/components/home/CategoryGrid';
import { EmptyState } from '@/components/common/EmptyState';
import styles from '@/components/homepage/shop-by-category/shop-by-category.module.css';

export const metadata: Metadata = buildMetadata(
  { pageType: 'page', title: 'Toy Categories – Shop Kids Toys by Type', description: 'Browse every toy category at Khilona Junction: educational, diecast, remote control, soft toys, puzzles, outdoor play and more, delivered across India.', canonicalPath: '/categories' },
  { title: 'Toy Categories – Shop Kids Toys by Type', description: 'Browse every toy category at Khilona Junction: educational, diecast, remote control, soft toys, puzzles, outdoor play and more, delivered across India.' },
);

export default async function CategoriesPage() {
  let categories: Category[] = [];  try {
    const res = await catalogApi.getCategories();
    categories = res.data ?? [];
  } catch {
    categories = [];
  }

  return (
    <ShopContainer>
      <div className="pb-20 lg:pb-0">
        <header className={styles.header}>
          <div className={styles.headerText}>
            <p className={styles.eyebrow}>Explore the collection</p>
            <h1 className={styles.heading}>
              Find Their Kind of <span className={styles.accent}>Fun</span>
            </h1>
            <p className={styles.subtitle}>
              Discover toys for every age, interest and imagination.
            </p>
          </div>
        </header>
        {categories.length > 0 ? (
          <CategoryGrid categories={categories} />
        ) : (
          <EmptyState title="No categories available" />
        )}
      </div>
    </ShopContainer>
  );
}
