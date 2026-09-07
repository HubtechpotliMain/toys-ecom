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

type Rule = {
  id: string;
  code: string;
  name: string;
  scope: string;
  requiredAttributes: string[];
  requiredComplianceFields: string[];
  isActive: boolean;
  priority: number;
};
type TypeRow = { id: string; name: string };

export default function CatalogRulesPage() {
  const qc = getQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [scope, setScope] = useState('product_type');
  const [typeId, setTypeId] = useState('');
  const [attrs, setAttrs] = useState('battery_required,max_load');
  const [compliance, setCompliance] = useState('bisNumber,manufacturer');
  const [error, setError] = useState<string | null>(null);

  const typesQ = useQuery({
    queryKey: ['pim', 'product-types'],
    queryFn: async () => ((await pimApi.productTypes()).data ?? []) as TypeRow[],
  });
  const listQ = useQuery({
    queryKey: ['pim', 'rules'],
    queryFn: async () => ((await pimApi.rules()).data ?? []) as Rule[],
  });

  const create = useMutation({
    mutationFn: () =>
      pimApi.createRule({
        code: code.trim(),
        name: name.trim(),
        scope,
        productTypeId: scope === 'product_type' ? typeId || null : null,
        requiredAttributes: attrs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        requiredComplianceFields: compliance
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        requiredContentSections: ['key_features', 'safety'],
        requiredMediaRoles: ['thumbnail', 'gallery'],
        priority: 100,
        isActive: true,
      }),
    onSuccess: async () => {
      setCode('');
      setName('');
      setError(null);
      await qc.invalidateQueries({ queryKey: ['pim', 'rules'] });
    },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => pimApi.deleteRule(id),
    onSuccess: async () => qc.invalidateQueries({ queryKey: ['pim', 'rules'] }),
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (listQ.isError) return <ErrorState onRetry={() => listQ.refetch()} />;

  return (
    <>
      <PageHeader
        title="Catalog Rules"
        description="Declarative requirements. Example: Ride On → battery, max load, motor power, charging time, BIS. No hardcoding in the wizard."
      />
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Add rule</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code e.g. ride-on-required" className="w-52" />
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-56" />
            <select className="h-10 rounded-md border px-3 text-sm" value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="global">global</option>
              <option value="product_type">product_type</option>
              <option value="category">category</option>
              <option value="brand">brand</option>
            </select>
            {scope === 'product_type' ? (
              <select className="h-10 rounded-md border px-3 text-sm" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                <option value="">Product type</option>
                {(typesQ.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <Input
            value={attrs}
            onChange={(e) => setAttrs(e.target.value)}
            placeholder="Required attribute codes (comma-separated)"
          />
          <Input
            value={compliance}
            onChange={(e) => setCompliance(e.target.value)}
            placeholder="Required compliance fields (comma-separated)"
          />
          <Button disabled={!code.trim() || !name.trim() || create.isPending} onClick={() => create.mutate()}>
            Create rule
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Required attrs</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {(listQ.data ?? []).map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3">{r.name}</td>
                  <td className="px-4 py-3">{r.scope}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {(Array.isArray(r.requiredAttributes) ? r.requiredAttributes : []).join(', ')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (confirm(`Delete rule "${r.name}"? This cannot be undone.`)) remove.mutate(r.id);
                      }}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
