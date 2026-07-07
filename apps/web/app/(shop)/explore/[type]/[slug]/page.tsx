import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DiscoveryLanding } from '@/components/discovery/DiscoveryLanding';
import { discoveryApi } from '@/lib/api';

const VALID_TYPES = ['age', 'interest', 'occasion', 'budget', 'trending'] as const;

interface PageProps {
  params: Promise<{ type: string; slug: string }>;
}

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { type, slug } = await params;
  try {
    const res = await discoveryApi.getLanding(type, slug);
    const dim = res.data?.dimension;
    if (!dim) return { title: 'Explore' };
    return {
      title: dim.seoTitle ?? dim.name,
      description: dim.seoDescription ?? dim.heroSubtitle ?? undefined,
      alternates: dim.canonicalPath ? { canonical: dim.canonicalPath } : undefined,
    };
  } catch {
    return { title: 'Explore' };
  }
}

export default async function ExploreDimensionPage({ params }: PageProps) {
  const { type, slug } = await params;
  if (!VALID_TYPES.includes(type as (typeof VALID_TYPES)[number])) notFound();

  try {
    const res = await discoveryApi.getLanding(type, slug);
    if (!res.data) notFound();
    return await DiscoveryLanding({ data: res.data });
  } catch {
    notFound();
  }
}
