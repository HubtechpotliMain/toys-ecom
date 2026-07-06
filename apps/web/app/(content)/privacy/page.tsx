import type { Metadata } from 'next';
import { generateCmsMetadata, CmsPageContent } from '@/components/content/CmsPageContent';

export async function generateMetadata(): Promise<Metadata> {
  return generateCmsMetadata('privacy', 'Privacy Policy');
}

export default function PrivacyPage() {
  return <CmsPageContent slug="privacy" fallbackTitle="Privacy Policy" />;
}
