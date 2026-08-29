'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { ordersApi, warehouseApi, type OrderListItem } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';

const STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Processing' },
  { value: 'packed', label: 'Packed' },
  { value: 'ready_to_ship', label: 'Ready to ship' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'failed', label: 'Failed' },
  { value: 'partially_returned', label: 'Partially returned' },
  { value: 'partially_refunded', label: 'Partially refunded' },
  { value: 'refunded', label: 'Refunded' },
];

const PAYMENT_STATUS = [
  { value: '', label: 'All payments' },
  { value: 'pending', label: 'Pending' },
  { value: 'captured', label: 'Captured' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];

const PAYMENT_METHOD = [
  { value: '', label: 'All methods' },
  { value: 'online', label: 'Online' },
  { value: 'cod', label: 'COD' },
];

const CHANNELS = [
  { value: '', label: 'All channels' },
  { value: 'web', label: 'Web' },
  { value: 'admin', label: 'Admin' },
  { value: 'app', label: 'App' },
];

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'total_desc', label: 'Total high→low' },
  { value: 'total_asc', label: 'Total low→high' },
];

const BULK_STATUSES = [
  'confirmed',
  'processing',
  'packed',
  'ready_to_ship',
  'shipped',
  'delivered',
  'completed',
];

const selectClass = 'h-10 rounded-md border border-input bg-background px-3 text-sm';

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OrdersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [channel, setChannel] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState('processing');

  const listParams = {
    q: search || undefined,
    status: status || undefined,
    paymentStatus: paymentStatus || undefined,
    paymentMethod: paymentMethod || undefined,
    channel: channel || undefined,
    warehouseId: warehouseId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    sort,
    page,
    limit: 50,
  };

  const { data: summary } = useQuery({
    queryKey: queryKeys.orders.summary,
    queryFn: async () => {
      const res = await ordersApi.dashboardSummary();
      return res.data as {
        todayOrders: number;
        todayRevenue: string;
        pendingOrders: number;
        processingOrders: number;
        shippedOrders: number;
        failedPayments: number;
        codOrders: number;
      };
    },
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses', 'list'],
    queryFn: async () => {
      const res = await warehouseApi.list();
      const payload = res.data as { id: string; name: string }[] | { items: { id: string; name: string }[] };
      return Array.isArray(payload) ? payload : payload?.items ?? [];
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.orders.list(listParams),
    queryFn: async () => {
      const res = await ordersApi.list(listParams);
      const payload = res.data as {
        items: OrderListItem[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      } | OrderListItem[];
      if (Array.isArray(payload)) {
        return { items: payload, pagination: { page: 1, limit: payload.length, total: payload.length, totalPages: 1 } };
      }
      return {
        items: payload?.items ?? [],
        pagination: payload?.pagination ?? { page: 1, limit: 50, total: 0, totalPages: 1 },
      };
    },
  });

  const items = data?.items ?? [];
  const pagination = data?.pagination;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === items.length) setSelected(new Set());
    else setSelected(new Set(items.map((o) => o.id)));
  };

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.orders.all });
    setSelected(new Set());
  };

  const bulkStatusMut = useMutation({
    mutationFn: () =>
      ordersApi.bulkStatus({ orderIds: [...selected], status: bulkStatus }),
    onSuccess: () => {
      invalidate();
      toast.success('Order status updated');
    },
    onError: (err: unknown) => toast.error(`Bulk status update failed — ${getQueryErrorMessage(err)}`),
  });

  const bulkCancelMut = useMutation({
    mutationFn: () => ordersApi.bulkCancel({ orderIds: [...selected] }),
    onSuccess: () => {
      invalidate();
      toast.success('Orders cancelled');
    },
    onError: (err: unknown) => toast.error(`Bulk cancel failed — ${getQueryErrorMessage(err)}`),
  });

  const exportMut = useMutation({
    mutationFn: async () => {
      const res = await ordersApi.export({
        orderIds: selected.size ? [...selected] : undefined,
        filters: selected.size
          ? undefined
          : {
              q: search || undefined,
              status: status || undefined,
              paymentStatus: paymentStatus || undefined,
              paymentMethod: paymentMethod || undefined,
              channel: channel || undefined,
              warehouseId: warehouseId || undefined,
              fromDate: fromDate || undefined,
              toDate: toDate || undefined,
            },
      });
      return res.data;
    },
    onSuccess: (payload) => {
      if (!payload?.csv) return;
      downloadCsv(payload.csv, `orders-export-${new Date().toISOString().slice(0, 10)}.csv`);
    },
    onError: (err: unknown) => toast.error(`Export failed — ${getQueryErrorMessage(err)}`),
  });

  const columns: ColumnDef<OrderListItem>[] = useMemo(
    () => [
      {
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            aria-label="Select all"
            checked={items.length > 0 && selected.size === items.length}
            onChange={toggleAll}
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.orderNumber}`}
            checked={selected.has(row.original.id)}
            onChange={() => toggle(row.original.id)}
          />
        ),
        enableSorting: false,
      },
      {
        accessorKey: 'orderNumber',
        header: 'Order #',
        cell: ({ row }) => (
          <Link href={`/orders/${row.original.id}`} className="font-medium text-primary hover:underline">
            {row.original.orderNumber}
          </Link>
        ),
      },
      { accessorKey: 'customerName', header: 'Customer' },
      { accessorKey: 'customerEmail', header: 'Email' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'paymentStatus',
        header: 'Payment',
        cell: ({ row }) => <StatusBadge status={row.original.paymentStatus} />,
      },
      {
        accessorKey: 'paymentMethod',
        header: 'Method',
        cell: ({ row }) => (
          <span className="uppercase text-xs text-muted-foreground">{row.original.paymentMethod ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'channel',
        header: 'Channel',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.channel ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: 'Total',
        cell: ({ row }) => formatCurrency(row.original.totalAmount),
      },
      {
        accessorKey: 'createdAt',
        header: 'Date',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selection state drives checkbox column
    [items, selected],
  );

  return (
    <>
      <PageHeader
        title="Orders"
        description="Search, filter, and bulk-manage enterprise orders"
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/oms">OMS Analytics</Link>
          </Button>
        }
      />
      {summary ? (
        <div className="mb-6 grid gap-4 md:grid-cols-4 lg:grid-cols-7">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Today</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.todayOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Revenue</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{formatCurrency(summary.todayRevenue)}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Pending</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-amber-600">{summary.pendingOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Processing</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.processingOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Shipped</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.shippedOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Failed Pay</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-red-600">{summary.failedPayments}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">COD</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.codOrders}</p></CardContent>
          </Card>
        </div>
      ) : null}

      <div className="mb-4 flex flex-col gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search order #, email, phone, name..." />
        <div className="flex flex-wrap gap-2">
          <select className={selectClass} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUS_FILTERS.map((f) => <option key={f.value || 'all'} value={f.value}>{f.label}</option>)}
          </select>
          <select className={selectClass} value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}>
            {PAYMENT_STATUS.map((f) => <option key={f.value || 'pay'} value={f.value}>{f.label}</option>)}
          </select>
          <select className={selectClass} value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }}>
            {PAYMENT_METHOD.map((f) => <option key={f.value || 'method'} value={f.value}>{f.label}</option>)}
          </select>
          <select className={selectClass} value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }}>
            {CHANNELS.map((f) => <option key={f.value || 'ch'} value={f.value}>{f.label}</option>)}
          </select>
          <select className={selectClass} value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setPage(1); }}>
            <option value="">All warehouses</option>
            {(warehouses ?? []).map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
          <input
            type="date"
            className={selectClass}
            value={fromDate}
            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            aria-label="From date"
          />
          <input
            type="date"
            className={selectClass}
            value={toDate}
            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            aria-label="To date"
          />
          <select className={selectClass} value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <Button
            variant="outline"
            size="sm"
            className="h-10"
            onClick={() => exportMut.mutate()}
            disabled={exportMut.isPending}
          >
            <Download className="mr-1 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border bg-muted/40 px-4 py-3">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <select className={selectClass} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
            {BULK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Button
            size="sm"
            onClick={() => {
              if (confirm(`Update status to "${bulkStatus}" for ${selected.size} order(s)?`)) bulkStatusMut.mutate();
            }}
            disabled={bulkStatusMut.isPending}
          >
            Update status
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              if (confirm(`Cancel ${selected.size} order(s)?`)) bulkCancelMut.mutate();
            }}
            disabled={bulkCancelMut.isPending}
          >
            Cancel selected
          </Button>
        </div>
      ) : null}

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <>
          <DataTable columns={columns} data={items} loading={isLoading} pageSize={50} />
          {pagination && pagination.totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages} · {pagination.total} orders
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
