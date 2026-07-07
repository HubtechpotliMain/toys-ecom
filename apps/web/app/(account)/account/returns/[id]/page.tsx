import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { ReturnDetailClient } from '@/components/account/ReturnDetailClient';

export const metadata: Metadata = { title: 'Return Details' };

export default async function ReturnDetailPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="Return details" />
      <ReturnDetailClient />
    </>
  );
}
