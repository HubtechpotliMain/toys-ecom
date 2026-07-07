import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { ReturnsListClient } from '@/components/account/ReturnsListClient';

export const metadata: Metadata = { title: 'Returns' };

export default async function ReturnsPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="Returns" description="Track your return requests" />
      <ReturnsListClient />
    </>
  );
}
