import type { Metadata } from 'next';
import { generatePolicyMetadata, PolicyContent } from '@/components/content/PolicyContent';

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
