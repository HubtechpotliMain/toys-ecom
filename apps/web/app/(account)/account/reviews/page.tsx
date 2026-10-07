import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { MyReviewsClient } from '@/components/account/MyReviewsClient';

export const metadata: Metadata = { title: 'My reviews' };

export default function MyReviewsPage() {
  return (
    <>
      <PageIntro
        title="My reviews"
        description="Reviews you have written"
        backHref="/account"
      />
      <MyReviewsClient />
    </>
  );
}
