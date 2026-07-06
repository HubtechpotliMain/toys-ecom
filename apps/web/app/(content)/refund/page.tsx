import type { Metadata } from 'next';
import { generateCmsMetadata, CmsPageContent } from '@/components/content/CmsPageContent';

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata('refund', 'Refund Policy');
}

export default function RefundPage() {
  return <CmsPageContent slug="refund" fallbackTitle="Refund Policy" />;
}
