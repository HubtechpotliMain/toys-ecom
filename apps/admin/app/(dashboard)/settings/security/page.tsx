import { PageHeader } from '@/components/page-header';
import { AdminChangePasswordForm } from '@/components/settings/admin-change-password-form';
import { AdminSessionsCard } from '@/components/settings/admin-sessions-card';

export default function AdminSecurityPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Security" description="Password and session management" />
      <AdminChangePasswordForm />
      <AdminSessionsCard />
    </div>
  );
}
