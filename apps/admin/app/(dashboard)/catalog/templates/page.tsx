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

type Tpl = {
  id: string;
  code: string;
  name: string;
  productTypeId?: string | null;
  attributeSetId?: string | null;
  isActive: boolean;
};
type TypeRow = { id: string; name: string };
type SetRow = { id: string; name: string };

export default function TemplatesPage() {
  const qc = getQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState('');
  const [setId, setSetId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const typesQ = useQuery({
    queryKey: ['pim', 'product-types'],
    queryFn: async () => ((await pimApi.productTypes()).data ?? []) as TypeRow[],
  });
  const setsQ = useQuery({
    queryKey: ['pim', 'attribute-sets'],
    queryFn: async () => ((await pimApi.attributeSets()).data ?? []) as SetRow[],
  });
  const listQ = useQuery({
    queryKey: ['pim', 'templates'],
    queryFn: async () => ((await pimApi.templates()).data ?? []) as Tpl[],
  });

  const create = useMutation({
    mutationFn: () =>
      pimApi.createTemplate({
        code: code.trim(),
        name: name.trim(),
        productTypeId: typeId || null,
        attributeSetId: setId || null,
        defaults: {},
        contentSeeds: { sections: ['key_features', 'learning_benefits', 'why_parents_love', 'safety', 'faqs'] },
      }),
    onSuccess: async () => {
      setCode('');
      setName('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'templates'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (listQ.isError) return <ErrorState onRetry={() => listQ.refetch()} />;

  return (
    <>
      <PageHeader
        title="Product Templates"
        description="Admins create templates (RC Car, Soft Toy…). Employees pick a template — attributes and content sections load automatically."
      />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Create template</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code" className="w-40" />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-56" />
          <select className="h-10 rounded-md border px-3 text-sm" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">Product type</option>
            {(typesQ.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select className="h-10 rounded-md border px-3 text-sm" value={setId} onChange={(e) => setSetId(e.target.value)}>
            <option value="">Attribute set</option>
            {(setsQ.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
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
                <th className="px-4 py-3">Active</th>
              </tr>
            </thead>
            <tbody>
              {(listQ.data ?? []).map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                  <td className="px-4 py-3">{t.name}</td>
                  <td className="px-4 py-3">{t.isActive ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
