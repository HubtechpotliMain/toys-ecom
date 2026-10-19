import type { ReactNode } from 'react';
import { gateProduct } from '@/lib/seo/route-gates';

// Runs outside ./loading.tsx so an unknown product is a real 404 (see route-gates.ts).
export default async function ProductLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await gateProduct(slug);
  return children;
}
