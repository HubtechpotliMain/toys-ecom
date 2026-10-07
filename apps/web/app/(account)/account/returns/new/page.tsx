import type { Metadata } from 'next';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { PageIntro } from '@/components/account/ui/primitives';
import { RowListSkeleton } from '@/components/account/ui/skeletons';

const ReturnWizard = dynamic(
  () => import('@/components/account/ReturnWizard').then((m) => m.ReturnWizard),
  { loading: () => <RowListSkeleton rows={3} /> },
);

export const metadata: Metadata = { title: 'New return' };

export default function NewReturnPage() {
  return (
    <>
      <PageIntro
        title="Request a return"
        description="Choose the items you want to send back and tell us why"
        backHref="/account/returns"
        backLabel="Returns"
      />
      <Suspense fallback={<RowListSkeleton rows={3} />}>
        <ReturnWizard />
      </Suspense>
    </>
  );
}
