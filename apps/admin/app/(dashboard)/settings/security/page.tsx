'use client';

import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { AdminChangePasswordForm } from '@/components/settings/admin-change-password-form';
import { AdminSessionsCard } from '@/components/settings/admin-sessions-card';
import { AdminTwoFactorCard } from '@/components/settings/admin-two-factor-card';
import { getCurrentAdmin } from '@/lib/auth';

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  invited: 'Invitation pending',
  suspended: 'Suspended',
  disabled: 'Disabled',
};

export default function AdminSecurityPage() {
  const { data: admin } = useQuery({ queryKey: ['admin-me'], queryFn: getCurrentAdmin });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account security"
        description="Your password, two-factor authentication, and signed-in devices"
      />

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Who you are signed in as</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">
                {admin ? `${admin.firstName} ${admin.lastName}` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium">{admin?.email ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Role</dt>
              <dd className="font-medium">{admin?.role ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-medium">
                {admin ? (STATUS_LABEL[admin.status] ?? admin.status) : '—'}
              </dd>
            </div>
            {admin?.lastLoginAt ? (
              <div>
                <dt className="text-muted-foreground">Last sign-in</dt>
                <dd className="font-medium">
                  {new Date(admin.lastLoginAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </dd>
              </div>
            ) : null}
            {admin?.passwordChangedAt ? (
              <div>
                <dt className="text-muted-foreground">Password last changed</dt>
                <dd className="font-medium">
                  {new Date(admin.passwordChangedAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </dd>
              </div>
            ) : null}
          </dl>
        </CardContent>
      </Card>

      <AdminTwoFactorCard />
      <AdminChangePasswordForm
        identifiers={[admin?.firstName, admin?.lastName, admin?.email?.split('@')[0]]}
      />
      <AdminSessionsCard />
    </div>
  );
}
