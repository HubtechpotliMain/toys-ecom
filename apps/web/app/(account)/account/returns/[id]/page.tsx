import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { ReturnDetailClient } from '@/components/account/ReturnDetailClient';

export const metadata: Metadata = { title: 'Return Details' };

export default function ReturnDetailPage() {
  return (
    <>
      <PageHeader title="Return details" />
      <ReturnDetailClient />
    </>
  );
}
