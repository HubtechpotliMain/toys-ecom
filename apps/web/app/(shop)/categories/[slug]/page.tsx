import type { Metadata } from 'next';
import {
  CategoryPageView,
  categoryPageMetadata,
  type SearchParams,
} from '@/components/category/CategoryPageView';

export const revalidate = 300;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return categoryPageMetadata({ slug, searchParams: sp });
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return CategoryPageView({ slug, searchParams: sp });
}
