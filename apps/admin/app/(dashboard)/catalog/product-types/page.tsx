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

type ProductType = { id: string; code: string; name: string; icon?: string | null; sortOrder: number; isActive: boolean };

export default function ProductTypesPage() {
  const qc = getQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: ['pim', 'product-types'],
    queryFn: async () => {
      const res = await pimApi.productTypes();
      return (res.data ?? []) as ProductType[];
    },
  });

  const create = useMutation({
    mutationFn: () => pimApi.createProductType({ code: code.trim(), name: name.trim() }),
    onSuccess: async () => {
      setCode('');
      setName('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'product-types'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Product Types" description="Toy taxonomy that drives attribute sets and templates. Add types without code changes." />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Add product type</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Code</label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="rc-toys" className="w-48" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="RC Toys" className="w-56" />
          </div>
          <Button disabled={!code.trim() || !name.trim() || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? 'Saving…' : 'Create'}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Active</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              ) : (data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-muted-foreground">
                    No types yet — run PIM seed or create above.
                  </td>
                </tr>
              ) : (
                (data ?? []).map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                    <td className="px-4 py-3">{t.name}</td>
                    <td className="px-4 py-3">{t.isActive ? 'Yes' : 'No'}</td>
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
