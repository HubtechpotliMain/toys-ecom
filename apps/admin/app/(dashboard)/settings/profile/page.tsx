'use client';

import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { ErrorState } from '@/components/error-state';
import { getCurrentAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';

export default function AdminProfilePage() {
  const { data: admin, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: getCurrentAdmin,
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Profile" description="Your admin account" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Profile" description="Your admin account" />
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>
            {isLoading ? 'Loading…' : `${admin?.firstName} ${admin?.lastName}`}
          </CardTitle>
          <CardDescription>{admin?.email}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Role:</span>{' '}
            {admin?.role ?? '—'}
          </p>
          <p>
            <span className="text-muted-foreground">Permissions:</span>{' '}
            {admin?.permissions?.length ?? 0} assigned
          </p>
        </CardContent>
      </Card>
    </>
  );
}
