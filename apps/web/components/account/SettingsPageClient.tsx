'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, MapPin, Shield, User } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { accountApi } from '@/lib/api';
import { PreferencesForm } from '@/components/account/PreferencesForm';
import {
  InlineError,
  PageIntro,
  Panel,
  RowLink,
  RowList,
  Section,
} from './ui/primitives';

export function SettingsPageClient() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleDeactivate = async () => {
    if (!confirm('Deactivate your account? You can contact support to reactivate.')) return;
    setError(null);
    try {
      await accountApi.deactivate('');
      router.push('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not deactivate the account.');
    }
  };

  const handleDeleteRequest = async () => {
    if (!confirm('Request permanent account deletion? Our team will review your request.')) return;
    setError(null);
    setNotice(null);
    try {
      await accountApi.requestDelete('');
      // Was a native `alert()`. The result of an irreversible-sounding
      // request belongs on the page that asked for it, not in a dialog the
      // customer dismisses and cannot get back.
      setNotice('Deletion request submitted. Our team will be in touch by email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the request.');
    }
  };

  return (
    <>
      <PageIntro title="Settings" description="Preferences and account options" backHref="/account" />

      <div className="space-y-8">
        <PreferencesForm />

        <Section title="Account" quiet>
          <Panel>
            <RowList>
              <RowLink href="/account/profile" label="Profile" icon={User} />
              <RowLink href="/account/security" label="Security" icon={Shield} />
              <RowLink href="/account/addresses" label="Addresses" icon={MapPin} />
              <RowLink href="/account/notifications" label="Notifications" icon={Bell} />
            </RowList>
          </Panel>
        </Section>

        {/*
          No red panel, no warning triangle. These are legitimate things a
          customer is entitled to do; the confirmation dialog is where the
          weight belongs, not in the decoration around the buttons.
        */}
        <Section
          title="Close account"
          quiet
          description="Deactivating hides your account; deletion is reviewed by our team and is permanent."
        >
          {error && <InlineError message={error} />}
          {notice && (
            <p className="mb-3 rounded-lg bg-forest-600/10 px-3 py-2 text-sm text-forest-700" role="status">
              {notice}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleDeactivate}>
              Deactivate account
            </Button>
            <Button variant="outline" size="sm" className="text-ember-700" onClick={handleDeleteRequest}>
              Request deletion
            </Button>
          </div>
        </Section>
      </div>
    </>
  );
}
