'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { Input } from '@repo/ui/input';
import { useReturnEligibility, useCreateReturn } from '@/hooks/use-returns';
import type { ReturnReason } from '@repo/types';

const REASONS: { value: ReturnReason; label: string }[] = [
  { value: 'damaged', label: 'Damaged item' },
  { value: 'wrong_product', label: 'Wrong product' },
  { value: 'missing_item', label: 'Missing item' },
  { value: 'quality_issue', label: 'Quality issue' },
  { value: 'changed_mind', label: 'Changed mind' },
  { value: 'defective', label: 'Defective' },
  { value: 'other', label: 'Other' },
];

export function ReturnWizard() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId') ?? undefined;
  const router = useRouter();
  const { data: eligibility, isLoading } = useReturnEligibility(orderId);
  const createReturn = useCreateReturn();
  const [reason, setReason] = useState<ReturnReason>('damaged');
  const [notes, setNotes] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  if (!orderId) {
    return <p className="text-muted-foreground">Select an order from your order history to start a return.</p>;
  }

  if (isLoading) return <p className="text-muted-foreground">Checking eligibility...</p>;

  if (!eligibility?.eligible) {
    return (
      <p className="text-destructive" role="alert">
        {eligibility?.reason ?? 'This order is not eligible for return.'}
      </p>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = eligibility.items
      .filter((i) => (quantities[i.orderItemId] ?? 0) > 0)
      .map((i) => ({
        orderItemId: i.orderItemId,
        quantity: quantities[i.orderItemId] ?? 1,
      }));
    if (!items.length) return;
    const res = await createReturn.mutateAsync({
      orderId,
      reason,
      notes: notes || undefined,
      items,
    });
    router.push(`/account/returns/${res.data?.id ?? ''}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" aria-label="Return request form">
      <div className="space-y-2">
        <Label>Order</Label>
        <p className="text-sm font-medium">#{eligibility.orderNumber}</p>
      </div>
      <div className="space-y-2">
        <Label>Reason</Label>
        <Select value={reason} onValueChange={(v) => setReason(v as ReturnReason)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {REASONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-3">
        <Label>Items to return</Label>
        {eligibility.items.map((item) => {
          const max = item.maxQuantity - item.alreadyReturned;
          if (max <= 0) return null;
          return (
            <div key={item.orderItemId} className="flex items-center justify-between gap-4 rounded-md border p-3">
              <span className="text-sm">{item.productName}</span>
              <Input
                type="number"
                min={0}
                max={max}
                className="w-20"
                value={quantities[item.orderItemId] ?? 0}
                onChange={(e) =>
                  setQuantities((q) => ({ ...q, [item.orderItemId]: parseInt(e.target.value, 10) || 0 }))
                }
                aria-label={`Quantity for ${item.productName}`}
              />
            </div>
          );
        })}
      </div>
      <div className="space-y-2">
        <Label htmlFor="return-notes">Notes (optional)</Label>
        <Textarea id="return-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
      </div>
      <Button type="submit" disabled={createReturn.isPending}>
        {createReturn.isPending ? 'Submitting...' : 'Submit return request'}
      </Button>
    </form>
  );
}
