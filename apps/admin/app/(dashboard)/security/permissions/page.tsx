'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SecurityPermissionsPage() {
  const catalog = useQuery({
    queryKey: queryKeys.security.permissions,
    queryFn: async () => {
      const res = await securityApi.permissions();
      return res.data as {
        permissions: Array<{ name: string; module: string; description: string }>;
        note: string;
      };
    },
  });

  const policies = useQuery({
    queryKey: queryKeys.security.policies,
    queryFn: async () => {
      const res = await securityApi.policies();
      return (res.data as Array<{
        slug: string;
        name: string;
        category: string;
        isActive: boolean;
        config: Record<string, unknown>;
      }>) ?? [];
    },
  });

  if (catalog.isError || policies.isError) {
    return (
      <>
        <PageHeader title="Permissions" description="Central catalog & security policies" />
        <ErrorState onRetry={() => { catalog.refetch(); policies.refetch(); }} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Permissions & Policies"
        description="Runtime RBAC via guards — catalog is the Security Platform source of truth"
      />
      <p className="mb-4 text-sm text-muted-foreground">
        Manage role assignments in <Link className="underline" href="/roles">Roles</Link>. {catalog.data?.note}
      </p>

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Permission catalog</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[480px] space-y-2 overflow-y-auto text-sm">
            {(catalog.data?.permissions ?? []).map((p) => (
              <div key={p.name} className="border-b py-2">
                <div className="font-mono text-xs">{p.name}</div>
                <div className="text-muted-foreground">{p.module} — {p.description}</div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Security policies</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[480px] space-y-3 overflow-y-auto text-sm">
            {(policies.data ?? []).map((p) => (
              <div key={p.slug} className="rounded border p-3">
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-muted-foreground">
                  {p.slug} · {p.category} · {p.isActive ? 'active' : 'inactive'}
                </div>
                <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(p.config, null, 2)}</pre>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
