'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const SAMPLES: Record<string, Record<string, unknown>> = {
  'web-api-catalog': { id: '1', slug: 'toy', name: 'Toy' },
  'web-api-auth': { tokens: { accessToken: 'x' }, user: { id: '1' } },
  'api-search': { hits: [], query: 'toy' },
  'api-ai': { content: 'ok' },
  'api-marketing': { code: 'SAVE10' },
  'api-notifications': { events: ['order.placed'] },
};

export default function QualityContractsPage() {
  const qc = useQueryClient();
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.quality.contracts,
    queryFn: async () => {
      const res = await qualityApi.contracts();
      return (res.data as Array<{
        slug: string;
        name: string;
        consumer: string;
        provider: string;
        lastStatus: string | null;
        lastCheckedAt: string | null;
      }>) ?? [];
    },
  });

  const validate = useMutation({
    mutationFn: (slug: string) =>
      qualityApi.validateContract(slug, SAMPLES[slug] ?? {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.quality.contracts }),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Contracts" description="Consumer ↔ provider contracts" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Contract Testing" description="Web ↔ API ↔ AI / Search / Marketing" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Contracts {isLoading ? '…' : `(${data?.length ?? 0})`}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(data ?? []).map((c) => (
            <div key={c.slug} className="flex flex-wrap items-center justify-between gap-2 border-b py-3">
              <div>
                <div className="font-medium">{c.name}</div>
                <div className="text-muted-foreground">
                  {c.consumer} → {c.provider} · {c.lastStatus ?? 'unknown'}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => validate.mutate(c.slug)}>
                Validate
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
