import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { ReturnDetailClient } from '@/components/account/ReturnDetailClient';

export const metadata: Metadata = { title: 'Return details' };

export default function ReturnDetailPage() {
  return (
    <>
      <PageIntro title="Return details" backHref="/account/returns" backLabel="Returns" />
      <ReturnDetailClient />
    </>
  );
}
