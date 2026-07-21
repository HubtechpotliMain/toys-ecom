'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function CxPreferencesAdminPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cx.rules,
    queryFn: async () => {
      const res = await cxApi.listRules();
      return res.data as Array<{ slug: string; name: string; ruleType: string; isActive: boolean; priority: number }> | null;
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Experience Rules & Preferences"
        description="Configurable personalization rules — never hardcode CX logic"
      />
      <Card>
        <CardHeader><CardTitle className="text-base">Active Experience Rules</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {isLoading && <div className="h-12 animate-pulse rounded bg-muted" />}
          {(data ?? []).map((rule) => (
            <div key={rule.slug} className="flex justify-between border-b py-2 text-sm">
              <div>
                <p className="font-medium">{rule.name}</p>
                <p className="text-muted-foreground">{rule.slug} · {rule.ruleType}</p>
              </div>
              <span>{rule.isActive ? 'Active' : 'Off'} · P{rule.priority}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
