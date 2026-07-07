import { SecuritySettings } from '@/components/account/SecuritySettings';
import { ActiveSessions } from '@/components/account/ActiveSessions';
import { PageHeader } from '@/components/common/PageHeader';

export default function SecurityPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Security" description="Manage your password and active sessions" />
      <SecuritySettings />
      <ActiveSessions />
    </div>
  );
}
