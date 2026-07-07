'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { ColumnDef } from '@tanstack/react-table';

interface RelationRow {
  id: string;
  relatedProductName: string;
  type: string;
  source: string;
  priority: number;
  isActive: boolean;
}

export default function ProductRelationshipsPage() {
  const [productId, setProductId] = useState('');
  const [searchId, setSearchId] = useState('');
  const [relatedId, setRelatedId] = useState('');
  const [relationType, setRelationType] = useState('related');
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.plm.relationships(searchId),
    queryFn: async () => {
      if (!searchId) return [];
      const res = await plmApi.listRelationships(searchId);
      return (res.data ?? []) as RelationRow[];
    },
    enabled: Boolean(searchId),
  });

  const { data: rules } = useQuery({
    queryKey: queryKeys.plm.relationshipRules,
    queryFn: async () => {
      const res = await plmApi.listRelationshipRules();
      return res.data ?? [];
    },
  });

  const createMut = useMutation({
    mutationFn: () => plmApi.createRelationship(searchId, { relatedProductId: relatedId, type: relationType, priority: 100 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.plm.relationships(searchId) }),
  });

  const regenMut = useMutation({
    mutationFn: () => plmApi.regenerateRelationships(searchId),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.plm.relationships(searchId) }),
  });

  const columns: ColumnDef<RelationRow>[] = [
    { accessorKey: 'relatedProductName', header: 'Related product' },
    { accessorKey: 'type', header: 'Type' },
    { accessorKey: 'source', header: 'Source' },
    { accessorKey: 'priority', header: 'Priority' },
    { accessorKey: 'isActive', header: 'Active', cell: ({ row }) => (row.original.isActive ? 'Yes' : 'No') },
  ];

  return (
    <>
      <PageHeader title="Product Relationships" description="Manual and automatic product relation management" />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[280px] flex-1">
          <label className="mb-1 block text-sm font-medium">Product ID</label>
          <SearchInput value={productId} onChange={setProductId} placeholder="Enter product UUID..." />
        </div>
        <Button onClick={() => setSearchId(productId)} disabled={!productId}>Load</Button>
        <Button variant="outline" onClick={() => regenMut.mutate()} disabled={!searchId || regenMut.isPending}>
          Auto-generate
        </Button>
      </div>

      {searchId && (
        <Card className="mb-6 border-white/10 bg-white/5 backdrop-blur-md">
          <CardHeader><CardTitle>Add manual relationship</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Input placeholder="Related product ID" value={relatedId} onChange={(e) => setRelatedId(e.target.value)} className="max-w-xs" />
            <Input placeholder="Type (related, upsell, ...)" value={relationType} onChange={(e) => setRelationType(e.target.value)} className="max-w-xs" />
            <Button onClick={() => createMut.mutate()} disabled={!relatedId || createMut.isPending}>Add</Button>
          </CardContent>
        </Card>
      )}

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}

      <Card className="mt-6 border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader><CardTitle>Active auto-rules ({Array.isArray(rules) ? rules.length : 0})</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Configure rules via API or seed defaults. Auto-generation uses category, brand, collection, price, and co-purchase strategies.
        </CardContent>
      </Card>
    </>
  );
}
