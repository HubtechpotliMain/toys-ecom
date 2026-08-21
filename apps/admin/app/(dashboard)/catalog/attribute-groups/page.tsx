'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { pimApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { getQueryClient } from '@/lib/query-client';

type Group = { id: string; code: string; name: string; sortOrder: number };

export default function AttributeGroupsPage() {
  const qc = getQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: ['pim', 'attribute-groups'],
    queryFn: async () => ((await pimApi.attributeGroups()).data ?? []) as Group[],
  });

  const create = useMutation({
    mutationFn: () => pimApi.createAttributeGroup({ code: code.trim(), name: name.trim() }),
    onSuccess: async () => {
      setCode('');
      setName('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'attribute-groups'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Attribute Groups" description="Organize attributes into General, Battery, Learning, Safety, Shipping, Compliance…" />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Add group</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code" className="w-40" />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-56" />
          <Button disabled={!code.trim() || !name.trim() || create.isPending} onClick={() => create.mutate()}>
            Create
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Order</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              ) : (
                (data ?? []).map((g) => (
                  <tr key={g.id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">{g.code}</td>
                    <td className="px-4 py-3">{g.name}</td>
                    <td className="px-4 py-3">{g.sortOrder}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
