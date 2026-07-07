import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { SettingsPageClient } from '@/components/account/SettingsPageClient';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return <SettingsPageClient />;
}
