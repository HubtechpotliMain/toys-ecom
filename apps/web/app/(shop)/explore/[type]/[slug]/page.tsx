import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DiscoveryLanding } from '@/components/discovery/DiscoveryLanding';
import { discoveryApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { exploreMeta, fallbackMeta } from '@/lib/seo-engine';

const VALID_TYPES = ['age', 'interest', 'occasion', 'budget', 'trending'] as const;

interface PageProps {
  params: Promise<{ type: string; slug: string }>;
}

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { type, slug } = await params;
  // notFound() outside try-catch so HTTP 404 fires before streaming begins.
  let dim;
  try {
    const res = await discoveryApi.getLanding(type, slug);
    dim = res.data?.dimension;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) notFound();
    return fallbackMeta('Explore');
  }
  if (!dim) notFound();
  return exploreMeta({
    name: dim.name,
    slug: dim.slug,
    type: dim.type,
    title: dim.seoTitle ?? null,
    description: dim.seoDescription ?? dim.heroSubtitle ?? null,
    canonicalPath: dim.canonicalPath ?? null,
  });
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
