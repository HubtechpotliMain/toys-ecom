import type { Metadata } from 'next';
import { generateCmsMetadata, CmsPageContent } from '@/components/content/CmsPageContent';

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata('terms', 'Terms of Service');
}

export default function TermsPage() {
  return <CmsPageContent slug="terms" fallbackTitle="Terms of Service" />;
}
