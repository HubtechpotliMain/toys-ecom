import type { Metadata } from 'next';
import { CategoryPageView, categoryPageMetadata } from '@/components/category/CategoryPageView';

/** Cached render of `/categories/{slug}/{sub}` with no query string; see ../page.tsx. */
export const revalidate = 300;
export async function generateStaticParams(): Promise<Array<{ slug: string; sub: string }>> {
  return [];
}
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string; sub: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, sub } = await params;
  return categoryPageMetadata({ slug, subSlug: sub, searchParams: {} });
}

export default async function CachedSubcategoryPage({ params }: Props) {
  const { slug, sub } = await params;
  return CategoryPageView({ slug, subSlug: sub, searchParams: {} });
}
