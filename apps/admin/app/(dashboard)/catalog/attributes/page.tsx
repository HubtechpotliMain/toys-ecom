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

type Attr = { id: string; name: string; type: string };

export default function CatalogAttributesPage() {
  const qc = getQueryClient();
  const [name, setName] = useState('');
  const [type, setType] = useState('select');
  const [options, setOptions] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: ['pim', 'attributes'],
    queryFn: async () => ((await pimApi.attributes()).data ?? []) as Attr[],
  });

  const create = useMutation({
    mutationFn: () =>
      pimApi.createAttribute({
        name: name.trim(),
        type,
        options: options
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      setName('');
      setOptions('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'attributes'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Attributes"
        description="Typed EAV definitions. Never add battery_type / material as DB columns — add attributes here."
      />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Add attribute</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-48" />
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="text">text</option>
            <option value="number">number</option>
            <option value="boolean">boolean</option>
            <option value="select">select</option>
            <option value="multiselect">multiselect</option>
          </select>
          <Input
            value={options}
            onChange={(e) => setOptions(e.target.value)}
            placeholder="Options (comma-separated)"
            className="w-72"
          />
          <Button disabled={!name.trim() || create.isPending} onClick={() => create.mutate()}>
            Create
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={2} className="px-4 py-6 text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              ) : (
                (data ?? []).map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="px-4 py-3">{a.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{a.type}</td>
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
