import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { ReturnsListClient } from '@/components/account/ReturnsListClient';

export const metadata: Metadata = { title: 'Returns' };

export default function ReturnsPage() {
  return (
    <>
      <PageHeader title="Returns" description="Track your return requests" />
      <ReturnsListClient />
    </>
  );
}
