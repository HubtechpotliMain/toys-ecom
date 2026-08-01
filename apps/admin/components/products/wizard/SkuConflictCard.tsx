'use client';

import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';

export type SkuConflictInfo = {
  sku: string;
  softDeletedProductId?: string | null;
  softDeletedProductName?: string | null;
};

export function SkuConflictCard({
  conflict,
  onRestore,
  onUseNewSku,
  restorePending,
}: {
  conflict: SkuConflictInfo;
  onRestore: () => void;
  onUseNewSku: () => void;
  restorePending?: boolean;
}) {
  const canRestore = Boolean(conflict.softDeletedProductId);

  return (
    <Card className="border-amber-300 bg-amber-50/60">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-amber-950">SKU already exists</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-amber-950/90">
          SKU <span className="font-mono font-medium">{conflict.sku}</span> is already in the catalog
          {conflict.softDeletedProductName ? (
            <>
              {' '}
              (deleted product: <span className="font-medium">{conflict.softDeletedProductName}</span>)
            </>
          ) : (
            '.'
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {canRestore ? (
            <Button disabled={restorePending} onClick={onRestore}>
              {restorePending ? 'Restoring…' : 'Restore previous product'}
            </Button>
          ) : null}
          <Button variant="outline" onClick={onUseNewSku}>
            Use new SKU
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
