import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import dynamic from 'next/dynamic';

const ReturnWizard = dynamic(
  () => import('@/components/account/ReturnWizard').then((m) => m.ReturnWizard),
  { loading: () => <p className="text-muted-foreground">Loading...</p> },
);

export const metadata: Metadata = { title: 'New Return' };

export default function NewReturnPage() {
  return (
    <>
      <PageHeader title="Request a return" description="Select items and reason for your return" />
      <Suspense fallback={<p className="text-muted-foreground">Loading...</p>}>
        <ReturnWizard />
      </Suspense>
    </>
  );
}
