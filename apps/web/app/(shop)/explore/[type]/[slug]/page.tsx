import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DiscoveryLanding } from '@/components/discovery/DiscoveryLanding';
import { discoveryApi } from '@/lib/api';
import { exploreMeta, fallbackMeta } from '@/lib/seo-engine';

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
    if (!dim) return fallbackMeta('Explore');
    return exploreMeta({
      name: dim.name,
      slug: dim.slug,
      type: dim.type,
      title: dim.seoTitle ?? null,
      description: dim.seoDescription ?? dim.heroSubtitle ?? null,
      canonicalPath: dim.canonicalPath ?? null,
    });
  } catch {
    return fallbackMeta('Explore');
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
