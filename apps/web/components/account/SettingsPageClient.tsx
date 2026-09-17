'use client';

import { PageHeader } from '@/components/common/PageHeader';
import { PreferencesForm } from '@/components/account/PreferencesForm';
import { Button } from '@repo/ui/button';
import { accountApi } from '@/lib/api';
import { useRouter } from 'next/navigation';

export function SettingsPageClient() {
  const router = useRouter();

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

      <section className="mt-10 space-y-4">
        <h2 className="font-semibold">Contact preferences</h2>
        <p className="text-sm text-muted-foreground">Phone is your primary contact. Email notifications may still be sent if an email is on file, but account recovery and OTPs use your phone number.</p>
      </section>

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
