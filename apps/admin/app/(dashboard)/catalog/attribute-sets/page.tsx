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

type SetRow = { id: string; code: string; name: string; productTypeId?: string | null; isActive: boolean };
type TypeRow = { id: string; code: string; name: string };

export default function AttributeSetsPage() {
  const qc = getQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const typesQ = useQuery({
    queryKey: ['pim', 'product-types'],
    queryFn: async () => ((await pimApi.productTypes()).data ?? []) as TypeRow[],
  });
  const setsQ = useQuery({
    queryKey: ['pim', 'attribute-sets'],
    queryFn: async () => ((await pimApi.attributeSets()).data ?? []) as SetRow[],
  });
  const detailQ = useQuery({
    enabled: !!selected,
    queryKey: ['pim', 'attribute-sets', selected],
    queryFn: async () => (await pimApi.attributeSetDetail(selected!)).data as {
      members: Array<{ attribute: { name: string }; member: { required: boolean; dataType: string } }>;
      brandIds: string[];
    },
  });

  const create = useMutation({
    mutationFn: () =>
      pimApi.createAttributeSet({
        code: code.trim(),
        name: name.trim(),
        productTypeId: typeId || undefined,
      }),
    onSuccess: async () => {
      setCode('');
      setName('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'attribute-sets'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (setsQ.isError) return <ErrorState onRetry={() => setsQ.refetch()} />;

  return (
    <>
      <PageHeader
        title="Attribute Sets"
        description="Bundles of attributes for a product type. Brand-scoped sets attach extra fields (LEGO, Hot Wheels)."
      />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Create set</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code" className="w-40" />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-56" />
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={typeId}
            onChange={(e) => setTypeId(e.target.value)}
          >
            <option value="">No type (brand-only)</option>
            {(typesQ.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button disabled={!code.trim() || !name.trim() || create.isPending} onClick={() => create.mutate()}>
            Create
          </Button>
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                </tr>
              </thead>
              <tbody>
                {(setsQ.data ?? []).map((s) => (
                  <tr
                    key={s.id}
                    className={`cursor-pointer border-b last:border-0 hover:bg-muted/30 ${selected === s.id ? 'bg-muted/40' : ''}`}
                    onClick={() => setSelected(s.id)}
                  >
                    <td className="px-4 py-3 font-mono text-xs">{s.code}</td>
                    <td className="px-4 py-3">{s.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Set members</CardTitle>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a set to view attributes.</p>
            ) : detailQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(detailQ.data?.members ?? []).map((m, i) => (
                  <li key={i} className="flex justify-between gap-2 border-b py-2 last:border-0">
                    <span>{m.attribute.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {m.member.dataType}
                      {m.member.required ? ' · required' : ''}
                    </span>
                  </li>
                ))}
                {(detailQ.data?.members ?? []).length === 0 ? (
                  <li className="text-muted-foreground">No attributes in this set yet.</li>
                ) : null}
                {(detailQ.data?.brandIds?.length ?? 0) > 0 ? (
                  <li className="pt-2 text-xs text-muted-foreground">Brand-scoped: {detailQ.data!.brandIds.length} brand(s)</li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
