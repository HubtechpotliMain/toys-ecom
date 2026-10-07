'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Warehouse } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { ordersApi, warehouseApi, type OrderListItem } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/utils';
import { KpiStrip } from '@/components/kpi-strip';
import { FilterBar, FilterField } from '@/components/filter-bar';
import { OrderCardList } from '@/components/orders/order-card-list';
import { PaymentBadge } from '@/components/orders/payment-badge';
import { ORDER_COLUMN_WIDTHS } from './order-list-layout';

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

  /**
   * warehouseId → name, from the list already fetched for the filter dropdown.
   * Presentation only: the rows still carry just the id, and nothing extra is
   * requested to resolve it.
   */
  const warehouseNames = useMemo(
    () => new Map((warehouses ?? []).map((w) => [w.id, w.name])),
    [warehouses],
  );

  const activeFilters = [status, paymentStatus, paymentMethod, channel, warehouseId, fromDate, toDate];
  const activeFilterCount = activeFilters.filter(Boolean).length;

  const clearFilters = () => {
    setStatus('');
    setPaymentStatus('');
    setPaymentMethod('');
    setChannel('');
    setWarehouseId('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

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

  /**
   * Seven priority columns, each with an explicit share of the width.
   *
   * The list used to carry eleven — order number, customer, email, phone,
   * status, payment, method, channel, total, date and the checkbox — sized by
   * their content, so at 1366px the table was wider than the window and the
   * total and date (the two numbers an operator scans for) sat off the right
   * edge behind a horizontal scrollbar. Email, phone, method and channel are
   * still shown: email and phone fold under the customer name, method under
   * the payment badge, and channel under the order number. Nothing was
   * removed from the screen, only from the column count. Everything else
   * belongs to the order detail page.
   */
  const columns: ColumnDef<OrderListItem>[] = useMemo(
    () => [
      {
        id: 'select',
        // Every width is a percentage and they sum to exactly 100, so with
        // `table-fixed` + `w-full` the table can never be wider than its
        // container — which is what made the old list scroll sideways. A
        // mixed px/percent set would overflow again as soon as the sidebar
        // is expanded on a 1280px screen.
        meta: { width: ORDER_COLUMN_WIDTHS.select },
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
            // The row is a link target; selecting must not navigate.
            onClick={(e) => e.stopPropagation()}
          />
        ),
        enableSorting: false,
      },
      {
        accessorKey: 'orderNumber',
        header: 'Order',
        // `max-w-0` is what makes `truncate` bite inside a table-fixed cell —
        // same trick the products list uses on its name/brand columns.
        meta: { width: ORDER_COLUMN_WIDTHS.orderNumber, className: 'max-w-0' },
        cell: ({ row }) => (
          <div className="min-w-0">
            <Link
              href={`/orders/${row.original.id}`}
              className="block truncate font-medium text-primary hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {row.original.orderNumber}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              {row.original.itemCount} item{row.original.itemCount === 1 ? '' : 's'}
              {row.original.channel ? ` · ${row.original.channel}` : ''}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'customerName',
        header: 'Customer',
        meta: { width: ORDER_COLUMN_WIDTHS.customer, className: 'max-w-0' },
        cell: ({ row }) => {
          const o = row.original;
          // The name column often held the phone number repeated verbatim
          // (guest COD orders store the phone as the name); don't print it twice.
          const secondary =
            o.customerEmail && o.customerEmail !== o.customerName
              ? o.customerEmail
              : o.customerPhone && o.customerPhone !== o.customerName
                ? o.customerPhone
                : null;
          return (
            <div className="min-w-0">
              <p className="truncate font-medium">{o.customerName || '—'}</p>
              {secondary ? (
                <p className="truncate text-xs text-muted-foreground">{secondary}</p>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        meta: { width: ORDER_COLUMN_WIDTHS.status },
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'paymentStatus',
        header: 'Payment',
        meta: { width: ORDER_COLUMN_WIDTHS.payment, className: 'max-w-0' },
        // Method first, state second. The old order ("Pending" over "ONLINE")
        // put the ambiguous word on top: a COD order awaiting its courier and a
        // prepaid order the customer never paid for both read "Pending", and
        // they call for opposite actions.
        cell: ({ row }) => (
          <PaymentBadge
            className="min-w-0"
            paymentMethod={row.original.paymentMethod}
            paymentStatus={row.original.paymentStatus}
            totalAmount={row.original.totalAmount}
          />
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: 'Total',
        meta: { width: ORDER_COLUMN_WIDTHS.total, className: 'text-right tabular-nums font-medium', headerClassName: 'text-right' },
        cell: ({ row }) => formatCurrency(row.original.totalAmount),
      },
      {
        accessorKey: 'createdAt',
        header: 'Date',
        meta: { width: ORDER_COLUMN_WIDTHS.createdAt, className: 'max-w-0' },
        // The fulfilling warehouse folds in here rather than taking a column of
        // its own: the list API returns only `warehouseId`, and the warehouse
        // names are already in memory for the filter dropdown above, so this
        // costs no extra request and no backend change.
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              {formatDateTime(row.original.createdAt)}
            </p>
            {warehouseNames.get(row.original.warehouseId ?? '') ? (
              <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                <Warehouse className="h-3 w-3 shrink-0" aria-hidden />
                <span className="truncate">
                  {warehouseNames.get(row.original.warehouseId ?? '')}
                </span>
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        meta: { width: ORDER_COLUMN_WIDTHS.actions, stickyRight: true, className: 'text-right' },
        cell: ({ row }) => (
          <Button variant="outline" size="sm" asChild className="h-8">
            <Link href={`/orders/${row.original.id}`} onClick={(e) => e.stopPropagation()}>
              View
            </Link>
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selection state drives checkbox column
    [items, selected, warehouseNames],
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
      <KpiStrip
        loading={!summary}
        items={[
          { label: 'Today', value: formatNumber(summary?.todayOrders) },
          { label: 'Revenue', value: formatCurrency(summary?.todayRevenue) },
          { label: 'Pending', value: formatNumber(summary?.pendingOrders), tone: 'warning' },
          { label: 'Processing', value: formatNumber(summary?.processingOrders), tone: 'info' },
          { label: 'Shipped', value: formatNumber(summary?.shippedOrders), tone: 'info' },
          { label: 'Failed pay', value: formatNumber(summary?.failedPayments), tone: 'danger' },
          { label: 'COD', value: formatNumber(summary?.codOrders) },
        ]}
      />

      <FilterBar
        search={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search order #, email, phone, name…"
          />
        }
        activeCount={activeFilterCount}
        onClear={clearFilters}
        collapsibleOnMobile
        actions={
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
        }
      >
        <FilterField label="Status">
          <select
            className={selectClass}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value || 'all'} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Payment">
          <select
            className={selectClass}
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
          >
            {PAYMENT_STATUS.map((f) => (
              <option key={f.value || 'pay'} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Method">
          <select
            className={selectClass}
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value);
              setPage(1);
            }}
          >
            {PAYMENT_METHOD.map((f) => (
              <option key={f.value || 'method'} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Channel">
          <select
            className={selectClass}
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value);
              setPage(1);
            }}
          >
            {CHANNELS.map((f) => (
              <option key={f.value || 'ch'} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Warehouse">
          <select
            className={selectClass}
            value={warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All warehouses</option>
            {(warehouses ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="From">
          <input
            type="date"
            className={selectClass}
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
          />
        </FilterField>
        <FilterField label="To">
          <input
            type="date"
            className={selectClass}
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
          />
        </FilterField>
        <FilterField label="Sort">
          <select className={selectClass} value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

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
          {/* Even seven columns cannot fit a phone, and below `xl` the 264px
              sidebar leaves too little for the trailing View button. Below
              that the same rows render as cards instead — same data, same
              links, no horizontal scrolling anywhere on the page. */}
          <div className="xl:hidden">
            <OrderCardList
              items={items}
              loading={isLoading}
              selected={selected}
              onToggle={toggle}
            />
          </div>
          <div className="hidden xl:block">
            <DataTable
              columns={columns}
              data={items}
              loading={isLoading}
              pageSize={50}
              layout="fixed"
              stickyHeader
            />
          </div>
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
