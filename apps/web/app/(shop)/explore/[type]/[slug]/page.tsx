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

// ISR opt-in: a dynamic segment without generateStaticParams is rendered on
// every request and `revalidate` only caches the fetches. Generating on first
// visit lets the full-route cache and <Link> prefetch do their job.
export async function generateStaticParams(): Promise<Array<Record<string, string>>> {
  return [];
}
export const dynamicParams = true;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { type, slug } = await params;
  if (!VALID_TYPES.includes(type as (typeof VALID_TYPES)[number])) notFound();
  // notFound() outside try-catch so HTTP 404 fires before streaming begins.
  let landing;
  try {
    const res = await discoveryApi.getLanding(type, slug);
    landing = res.data;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) notFound();
    return fallbackMeta('Explore');
  }
  const dim = landing?.dimension;
  if (!dim) notFound();
  return exploreMeta({
    name: dim.name,
    slug: dim.slug,
    type: dim.type,
    title: dim.seoTitle ?? null,
    description: dim.seoDescription ?? dim.heroSubtitle ?? null,
    canonicalPath: dim.canonicalPath ?? null,
    imageUrl: dim.heroImageUrl ?? null,
    // Empty or near-empty dimensions (every interest/occasion/trending page
    // in Sept 2026) are noindex,follow until they hold real products.
    productCount: landing?.meta?.total ?? 0,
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
