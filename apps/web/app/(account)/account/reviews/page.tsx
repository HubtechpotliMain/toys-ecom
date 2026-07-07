import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { MyReviewsClient } from '@/components/account/MyReviewsClient';

export const metadata: Metadata = { title: 'My Reviews' };

export default async function MyReviewsPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="My reviews" description="Reviews you have submitted" />
      <MyReviewsClient />
    </>
  );
}
