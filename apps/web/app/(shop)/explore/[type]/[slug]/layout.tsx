import type { ReactNode } from 'react';
import { gateExploreLanding } from '@/lib/seo/route-gates';

// Runs outside ./loading.tsx so an unknown explore page is a real 404 (see route-gates.ts).
// This route lives outside (listing) for the same reason: that group's loading.tsx
// would wrap this layout too and flush a 200 before the gate could answer.
export default async function ExploreLandingLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ type: string; slug: string }>;
}) {
  const { type, slug } = await params;
  await gateExploreLanding(type, slug);
  return children;
}
