'use client';

import { use, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { returnsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

type Disposition = 'restock' | 'damaged' | 'discard' | 'repair';

export default function ReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [rejectReason, setRejectReason] = useState('');
  const [dispositions, setDispositions] = useState<Record<string, Disposition>>({});
  const queryClient = getQueryClient();

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.returns.detail(id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.returns.all });
  };

  const { data: ret, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.returns.detail(id),
    queryFn: async () => {
      const res = await returnsApi.get(id);
      return res.data as {
        id: string;
        returnNumber?: string;
        orderNumber: string;
        orderId: string;
        status: string;
        reason: string;
        notes?: string;
        returnType?: string;
        createdAt: string;
        items: Array<{
          id: string;
          productName: string;
          quantity: number;
          unitPrice?: string;
          qcDisposition?: string | null;
        }>;
        refund?: { amount: string; status: string; refundNumber?: string } | null;
        creditNote?: { creditNoteNumber: string; pdfUrl?: string | null; amount: string } | null;
        statusHistory?: Array<{ status: string; at: string; note?: string | null }>;
        allowedTransitions?: string[];
      };
    },
  });

  const errHandler = (label: string) => (err: unknown) => {
    toast.error(`${label} failed — ${getQueryErrorMessage(err)}`);
  };
  const approve = useMutation({
    mutationFn: () => returnsApi.approve(id),
    onSuccess: async () => { await invalidate(); toast.success('Return approved'); },
    onError: errHandler('Approve'),
  });
  const reject = useMutation({
    mutationFn: () => returnsApi.reject(id, rejectReason || 'Rejected by admin'),
    onSuccess: async () => { await invalidate(); toast.success('Return rejected'); },
    onError: errHandler('Reject'),
  });
  const pickup = useMutation({
    mutationFn: () => returnsApi.pickup(id),
    onSuccess: async () => { await invalidate(); toast.success('Pickup scheduled'); },
    onError: errHandler('Pickup'),
  });
  const receive = useMutation({
    mutationFn: () => returnsApi.receive(id),
    onSuccess: async () => { await invalidate(); toast.success('Return received'); },
    onError: errHandler('Receive'),
  });
  const qc = useMutation({
    mutationFn: () =>
      returnsApi.qc(id, {
        items: (ret?.items ?? []).map((item) => ({
          returnItemId: item.id,
          disposition: dispositions[item.id] ?? 'restock',
        })),
        qcNotes: 'QC completed in admin',
      }),
    onSuccess: async () => { await invalidate(); toast.success('QC completed'); },
    onError: errHandler('QC'),
  });
  const refund = useMutation({
    mutationFn: () => returnsApi.refund(id, { refundMethod: 'original' }),
    onSuccess: async () => { await invalidate(); toast.success('Refund issued'); },
    onError: errHandler('Refund'),
  });

  if (isError) {
    return (
      <>
        <Button variant="ghost" asChild className="mb-4">
          <Link href="/returns"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link>
        </Button>
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading || !ret) {
    return <div className="h-64 animate-pulse rounded bg-muted" />;
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/returns"><ArrowLeft className="mr-2 h-4 w-4" />Back to Returns</Link>
      </Button>

      <PageHeader
        title={ret.returnNumber ?? `Return ${ret.id.slice(0, 8)}`}
        description={`Order ${ret.orderNumber} · ${formatDateTime(ret.createdAt)}`}
        actions={<StatusBadge status={ret.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-lg">Items</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {ret.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between border-b pb-3 last:border-0">
                <div>
                  <p className="font-medium">{item.productName}</p>
                  <p className="text-sm text-muted-foreground">Qty: {item.quantity}</p>
                  {item.qcDisposition ? (
                    <p className="text-xs text-muted-foreground">QC: {item.qcDisposition}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  {item.unitPrice ? <span>{formatCurrency(item.unitPrice)}</span> : null}
                  {ret.status === 'received' ? (
                    <select
                      className="h-9 rounded-md border px-2 text-sm"
                      value={dispositions[item.id] ?? 'restock'}
                      onChange={(e) =>
                        setDispositions((d) => ({ ...d, [item.id]: e.target.value as Disposition }))
                      }
                    >
                      <option value="restock">Restock</option>
                      <option value="damaged">Damaged</option>
                      <option value="discard">Discard</option>
                      <option value="repair">Repair</option>
                    </select>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-lg">Details</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><span className="text-muted-foreground">Reason:</span> {ret.reason}</p>
              <p><span className="text-muted-foreground">Type:</span> {ret.returnType ?? 'return'}</p>
              {ret.notes ? <p><span className="text-muted-foreground">Notes:</span> {ret.notes}</p> : null}
              <Button variant="outline" size="sm" asChild>
                <Link href={`/orders/${ret.orderId}`}>View order</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Workflow</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {ret.status === 'requested' ? (
                <>
                  <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate()}>Approve</Button>
                  <input
                    className="h-9 flex-1 rounded-md border px-2 text-sm"
                    placeholder="Reject reason"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <Button size="sm" variant="destructive" disabled={reject.isPending} onClick={() => reject.mutate()}>
                    Reject
                  </Button>
                </>
              ) : null}
              {ret.status === 'approved' ? (
                <Button size="sm" disabled={pickup.isPending} onClick={() => pickup.mutate()}>Mark picked up</Button>
              ) : null}
              {['approved', 'picked_up'].includes(ret.status) ? (
                <Button size="sm" disabled={receive.isPending} onClick={() => receive.mutate()}>Mark received</Button>
              ) : null}
              {ret.status === 'received' ? (
                <Button size="sm" disabled={qc.isPending} onClick={() => qc.mutate()}>Complete QC</Button>
              ) : null}
              {['qc_passed', 'qc_failed', 'exchange_pending'].includes(ret.status) ? (
                <Button size="sm" disabled={refund.isPending} onClick={() => refund.mutate()}>Process refund</Button>
              ) : null}
            </CardContent>
          </Card>

          {ret.refund || ret.creditNote ? (
            <Card>
              <CardHeader><CardTitle className="text-lg">Refund / Credit note</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {ret.refund ? (
                  <p>Refund {ret.refund.refundNumber}: {formatCurrency(ret.refund.amount)} ({ret.refund.status})</p>
                ) : null}
                {ret.creditNote ? (
                  <div className="flex items-center gap-2">
                    <span>CN {ret.creditNote.creditNoteNumber}: {formatCurrency(ret.creditNote.amount)}</span>
                    {ret.creditNote.pdfUrl ? (
                      <Button size="sm" variant="outline" asChild>
                        <a href={ret.creditNote.pdfUrl} target="_blank" rel="noreferrer">PDF</a>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Card className="lg:col-span-3">
          <CardHeader><CardTitle className="text-lg">Timeline</CardTitle></CardHeader>
          <CardContent>
            <ol className="relative space-y-3 border-l pl-6">
              {(ret.statusHistory ?? []).map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative">
                  <span className="absolute -left-[1.625rem] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                  <div className="flex gap-2 items-center">
                    <StatusBadge status={e.status} />
                    <span className="text-xs text-muted-foreground">{formatDateTime(e.at)}</span>
                  </div>
                  {e.note ? <p className="text-sm mt-1">{e.note}</p> : null}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
