import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { SecuritySettings } from '@/components/account/SecuritySettings';
import { ActiveSessions } from '@/components/account/ActiveSessions';

export const metadata: Metadata = { title: 'Security' };

export default function SecurityPage() {
  return (
    <>
      <PageIntro
        title="Security"
        description="Your password and the devices you are signed in on"
        backHref="/account"
      />
      <div className="space-y-8">
        <SecuritySettings />
        <ActiveSessions />
      </div>
    </>
  );
}
