import type { Metadata } from 'next';
import { generateCmsMetadata, CmsPageContent } from '@/components/content/CmsPageContent';

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata('about', 'About Us');
}

export default function AboutPage() {
  return <CmsPageContent slug="about" fallbackTitle="About Us" />;
}
