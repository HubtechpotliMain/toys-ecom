import type { Metadata } from 'next';
import { generateCmsMetadata, CmsPageContent } from '@/components/content/CmsPageContent';

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata('shipping-policy', 'Shipping Policy');
}

export default function ShippingPolicyPage() {
  return <CmsPageContent slug="shipping-policy" fallbackTitle="Shipping Policy" />;
}
