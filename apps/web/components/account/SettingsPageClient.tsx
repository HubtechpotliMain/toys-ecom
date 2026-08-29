'use client';

import { PageHeader } from '@/components/common/PageHeader';
import { PreferencesForm } from '@/components/account/PreferencesForm';
import { Button } from '@repo/ui/button';
import { accountApi } from '@/lib/api';
import { useRouter } from 'next/navigation';

export function SettingsPageClient() {
  const router = useRouter();

  // Auth is via HttpOnly cookie attached by /api/proxy server-side.
  const handleDeactivate = async () => {
    if (!confirm('Deactivate your account? You can contact support to reactivate.')) return;
    await accountApi.deactivate('');
    router.push('/login');
  };

  const handleDeleteRequest = async () => {
    if (!confirm('Request permanent account deletion? Our team will review your request.')) return;
    await accountApi.requestDelete('');
    alert('Deletion request submitted.');
  };

  return (
    <>
      <PageHeader title="Settings" description="Preferences and account options" />
      <PreferencesForm />
      <section className="mt-10 space-y-4 border-t pt-8">
        <h2 className="font-semibold text-destructive">Danger zone</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDeactivate}>Deactivate account</Button>
          <Button variant="destructive" onClick={handleDeleteRequest}>Request account deletion</Button>
        </div>
      </section>
    </>
  );
}
