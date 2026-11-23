import type { ReactNode } from 'react';
import { gateCategory } from '@/lib/seo/route-gates';

// Runs outside ./(cat)/loading.tsx so an unknown category is a real 404 (see route-gates.ts).
// Subcategory pages sit beside the (cat) group, so they never render inside a Suspense boundary.
export default async function CategoryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await gateCategory(slug);
  return children;
}
