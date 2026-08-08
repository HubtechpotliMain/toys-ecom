import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { MyReviewsClient } from '@/components/account/MyReviewsClient';

export const metadata: Metadata = { title: 'My Reviews' };

export default function MyReviewsPage() {
  return (
    <>
      <PageHeader title="My reviews" description="Reviews you have submitted" />
      <MyReviewsClient />
    </>
  );
}
