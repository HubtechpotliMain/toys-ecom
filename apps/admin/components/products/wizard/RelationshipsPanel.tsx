'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { plmApi } from '@/lib/api';
import { useState } from 'react';

interface RelationshipsPanelProps {
  productId: string;
}

type RelationshipRow = {
  id: string;
  type: string;
  targetProductId: string;
  targetName?: string;
  sortOrder?: number;
};

export function RelationshipsPanel({ productId }: RelationshipsPanelProps) {
  const [targetId, setTargetId] = useState('');
  const [relType, setRelType] = useState('related');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const relQ = useQuery({
    queryKey: ['plm', 'relationships', productId],
    queryFn: async () => {
      const res = await plmApi.listRelationships(productId);
      return (res.data ?? []) as RelationshipRow[];
    },
  });

  const refresh = () => void relQ.refetch();

  const create = async () => {
    if (!targetId.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await plmApi.createRelationship(productId, {
        type: relType,
        targetProductId: targetId.trim(),
      });
      setTargetId('');
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create relationship');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    try {
      await plmApi.deleteRelationship(id);
      refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col-span-full space-y-3 rounded-md border p-4">
      <h3 className="text-sm font-medium">Product relationships</h3>
      <p className="text-xs text-muted-foreground">
        Link related, upsell, or cross-sell products. Target ID is the related product UUID.
      </p>
      <ul className="divide-y rounded-md border text-sm">
        {(relQ.data ?? []).length === 0 ? (
          <li className="p-3 text-muted-foreground">No relationships yet.</li>
        ) : (
          (relQ.data ?? []).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 p-3">
              <div>
                <span className="font-medium capitalize">{r.type}</span>
                <span className="ml-2 text-xs text-muted-foreground">{r.targetName ?? r.targetProductId}</span>
              </div>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => remove(r.id)}>
                Remove
              </Button>
            </li>
          ))
        )}
      </ul>
      <div className="grid gap-2 md:grid-cols-3">
        <select
          className="flex h-10 rounded-md border px-3 text-sm"
          value={relType}
          onChange={(e) => setRelType(e.target.value)}
        >
          <option value="related">Related</option>
          <option value="upsell">Upsell</option>
          <option value="cross_sell">Cross-sell</option>
          <option value="accessory">Accessory</option>
        </select>
        <Input placeholder="Target product ID" value={targetId} onChange={(e) => setTargetId(e.target.value)} />
        <Button type="button" disabled={busy || !targetId.trim()} onClick={create}>
          Add relationship
        </Button>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
