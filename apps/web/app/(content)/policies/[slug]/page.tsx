import type { Metadata } from 'next';
import { generatePolicyMetadata, PolicyContent } from '@/components/content/PolicyContent';

// Cached per slug and refreshed every five minutes, or at once when the CMS
// revalidates the `policies` tag. Transient API errors are rethrown by
// PolicyContent, so a blip is never stored as a missing policy.
export const revalidate = 300;
export const dynamicParams = true;
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  return [];
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const title = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return generatePolicyMetadata(slug, title);
}

export default async function PolicyPage({ params }: PageProps) {
  const { slug } = await params;
  const title = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return <PolicyContent slug={slug} fallbackTitle={title} />;
}
