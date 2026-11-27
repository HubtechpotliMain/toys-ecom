'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Download, Info, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { FilterBar, FilterField } from '@/components/filter-bar';
import { OrderCardList } from '@/components/orders/order-card-list';
import { OrdersOverviewCards } from '@/components/orders/orders-overview-cards';
import { BulkActionBar, type BulkKind } from '@/components/orders/order-bulk-actions';
import { SORTABLE, buildOrderColumns, sortToState } from '@/components/orders/orders-table-columns';
import { EXTRA_VIEW_LABEL, ORDER_TABS, PILL_CLASS, tabIsActive } from '@/components/orders/order-status-model';
import { toApiParams, useOrderFilters } from '@/components/orders/use-order-filters';
import { ordersApi, shippingApi, warehouseApi, type BulkOrderResult, type OrderListItem } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { useAdminPermissions } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { formatNumber } from '@/lib/utils';

const PAGE_SIZE = 25;

const STATUS_OPTIONS = [
  ['', 'All order statuses'],
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['processing', 'Processing'],
  ['packed', 'Packed'],
  ['ready_to_ship', 'Ready to ship'],
  ['shipped', 'Shipped'],
  ['out_for_delivery', 'Out for delivery'],
  ['delivered', 'Delivered'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
  ['failed', 'Payment failed'],
  ['refunded', 'Refunded'],
  ['partially_returned', 'Partially returned'],
  ['partially_refunded', 'Partially refunded'],
] as const;
const PAYMENT_STATUS_OPTIONS = [
  ['', 'All payment statuses'],
  ['pending', 'Pending / not collected'],
  ['captured', 'Captured'],
  ['failed', 'Failed'],
  ['refunded', 'Refunded'],
] as const;
const METHOD_OPTIONS = [['', 'All methods'], ['online', 'Prepaid'], ['cod', 'Cash on delivery']] as const;
const SHIPMENT_OPTIONS = [
  ['', 'Any shipment'],
  ['none', 'No shipment yet'],
  ['created', 'Created'],
  ['awb_assigned', 'AWB assigned'],
  ['pickup_scheduled', 'Pickup scheduled'],
  ['shipped', 'In transit'],
  ['create_failed', 'Create failed'],
] as const;
const PARTNER_OPTIONS = [
  ['', 'Any partner'],
  ['amazon_shipping', 'Amazon Shipping'],
  ['delhivery', 'Delhivery'],
  ['dtdc', 'DTDC'],
  ['blue_dart', 'Blue Dart'],
  ['ekart', 'Ekart'],
  ['xpressbees', 'XpressBees'],
  ['shadowfax', 'Shadowfax'],
  ['india_post', 'India Post'],
  ['other', 'Other'],
] as const;
const COURIER_STATUS_OPTIONS = [
  ['', 'Any courier status'],
  ['BOOKED', 'Booked'],
  ['PICKED_UP', 'Picked up'],
  ['IN_TRANSIT', 'In transit'],
  ['OUT_FOR_DELIVERY', 'Out for delivery'],
  ['NDR', 'Delivery failed'],
  ['DELIVERED', 'Delivered'],
  ['RTO_INITIATED', 'Return to origin'],
  ['RTO_IN_TRANSIT', 'Returning'],
  ['RTO_DELIVERED', 'Returned'],
] as const;
const CHANNEL_OPTIONS = [['', 'All channels'], ['web', 'Web'], ['app', 'App'], ['admin', 'Admin']] as const;
const SORT_OPTIONS = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['total_desc', 'Total: high → low'],
  ['total_asc', 'Total: low → high'],
  ['number_desc', 'Order #: Z → A'],
  ['number_asc', 'Order #: A → Z'],
  ['status_asc', 'Status A → Z'],
] as const;

const VIEW_HELP: Record<string, string> = {
  queue:
    'Orders cleared for fulfillment and waiting on your team: prepaid orders with a verified gateway capture for the order amount, and COD orders the customer confirmed. Unpaid, failed and cancelled orders never appear here.',
  all: 'Every order, whatever its state — including cancelled and payment-failed ones. Use the filters to narrow it.',
  payment_issues:
    'Orders whose payment is not settled: awaiting payment, failed, COD not yet confirmed, or marked paid without a matching verified capture. None of these may be fulfilled until resolved.',
  cancelled: 'Cancelled and refunded orders. Open one for its cancellation and refund history.',
  in_transit: 'Settled orders handed to the courier and not yet delivered.',
  delivered: 'Delivered and completed orders.',
  returns_rto: 'Orders in the returns workflow, plus shipments the courier reports as undelivered or returning to origin (NDR / RTO).',
  delivered_today: 'Orders whose delivery was recorded since 00:00 IST today.',
  cod_to_collect:
    'Confirmed COD orders not yet delivered. The amount is what couriers are expected to collect — it is not money received.',
};

const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (v: string) => void;
}) {
  return (
    <FilterField label={label}>
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v || 'all'} value={v}>
            {l}
          </option>
        ))}
      </select>
    </FilterField>
  );
}

function OrdersScreen() {
  const qc = useQueryClient();
  const { can } = useAdminPermissions();
  const { filters, update, clearNarrowing, activeCount } = useOrderFilters();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const listParams = useMemo(() => ({ ...toApiParams(filters, { includePaging: true }), limit: PAGE_SIZE }), [filters]);
  const overviewParams = useMemo(() => {
    const p = toApiParams(filters);
    delete p.view;
    delete p.stage;
    delete p.sort;
    return p;
  }, [filters]);

  const overview = useQuery({
    queryKey: queryKeys.orders.overview(overviewParams),
    queryFn: async () => (await ordersApi.overview(overviewParams)).data!,
    refetchInterval: 60_000,
  });

  const list = useQuery({
    queryKey: queryKeys.orders.list(listParams),
    queryFn: async () => {
      const payload = (await ordersApi.list(listParams)).data as {
        items: OrderListItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
      return { items: payload?.items ?? [], pagination: payload?.pagination ?? { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 } };
    },
    placeholderData: (prev) => prev,
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses', 'list'],
    queryFn: async () => {
      const payload = (await warehouseApi.list()).data as { id: string; name: string }[] | { items: { id: string; name: string }[] };
      return Array.isArray(payload) ? payload : payload?.items ?? [];
    },
  });

  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const pagination = list.data?.pagination;

  // Selection is limited to the result set on screen: changing the view,
  // filters or page clears it, so a bulk action never reaches hidden orders.
  const listKey = JSON.stringify(listParams);
  useEffect(() => setSelected(new Set()), [listKey]);

  const selectedOrders = items.filter((o) => selected.has(o.id));
  const allSelected = items.length > 0 && items.every((o) => selected.has(o.id));
  const someSelected = items.some((o) => selected.has(o.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(items.map((o) => o.id)));

  const refresh = () => void qc.invalidateQueries({ queryKey: queryKeys.orders.all });

  const exportMut = useMutation({
    mutationFn: async (ids?: string[]) => {
      const filtersForExport = toApiParams(filters) as Record<string, string | undefined>;
      return (await ordersApi.export(ids?.length ? { orderIds: ids } : { filters: filtersForExport })).data!;
    },
    onSuccess: (payload) => {
      if (!payload?.csv) return;
      downloadCsv(payload.csv, `orders-${filters.view}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success(`Exported ${payload.count} order${payload.count === 1 ? '' : 's'}${payload.truncated ? ' (first 2,000 — narrow the filters for the rest)' : ''}`);
    },
    onError: (err: unknown) => toast.error(`Export failed — ${getQueryErrorMessage(err)}`),
  });

  const runBulk = async (kind: BulkKind, ids: string[]): Promise<BulkOrderResult> => {
    try {
      const res =
        kind === 'processing'
          ? await ordersApi.bulkStatus({ orderIds: ids, status: 'processing' })
          : kind === 'shipments'
            ? await shippingApi.createShipmentsBulk(ids)
            : await ordersApi.bulkCancel({ orderIds: ids });
      const data = res.data!;
      const numbers = new Map(items.map((o) => [o.id, o.orderNumber]));
      data.results = data.results.map((r) => ({ ...r, orderNumber: r.orderNumber ?? numbers.get(r.id) }));
      if (data.failed) toast.warning(`${data.failed} of ${data.total} order(s) failed — see the details.`);
      else toast.success(`${data.succeeded} order(s) updated`);
      return data;
    } catch (err) {
      toast.error(`Bulk action failed — ${getQueryErrorMessage(err)}`);
      throw err;
    } finally {
      setSelected(new Set());
      refresh();
    }
  };

  const columns = useMemo(
    () => buildOrderColumns({ selected, allSelected, someSelected, onToggle: toggle, onToggleAll: toggleAll }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selection drives the checkbox column
    [selected, allSelected, someSelected, items],
  );

  const tabs = overview.data?.tabs;
  const isExtraView = !ORDER_TABS.some((t) => t.view === filters.view);
  const setView = (view: string, stage = '') => update({ view, stage });

  return (
    <>
      <PageHeader
        title="Orders"
        description="Fulfil verified orders, resolve payment issues, and track every order to delivery."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={refresh} disabled={list.isFetching} aria-label="Refresh orders">
              <RefreshCw className={cn('mr-1.5 h-4 w-4', list.isFetching && 'animate-spin')} aria-hidden />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportMut.mutate(undefined)} disabled={exportMut.isPending}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden />
              Export CSV
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/oms">
                <BarChart3 className="mr-1.5 h-4 w-4" aria-hidden />
                OMS Analytics
              </Link>
            </Button>
          </div>
        }
      />

      <OrdersOverviewCards
        data={overview.data}
        loading={overview.isLoading}
        error={overview.isError}
        onRetry={() => void overview.refetch()}
        active={{ view: filters.view, stage: filters.stage || undefined }}
        onSelect={(t) => setView(t.view, t.stage)}
      />

      <div className="mb-3" data-testid="order-tabs">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Order views">
          {ORDER_TABS.map((t) => {
            const active = tabIsActive(t, filters.view, filters.stage);
            const count = tabs?.[t.count];
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(t.view, t.stage ?? '')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-black/[0.1] bg-card text-foreground hover:bg-muted',
                )}
              >
                {t.label}
                <span
                  className={cn(
                    'min-w-[1.35rem] rounded-full border px-1 text-center text-[11px] font-bold leading-5 tabular-nums',
                    active ? 'border-white/30 bg-white/20 text-background' : PILL_CLASS[t.tone],
                  )}
                >
                  {overview.isLoading ? '…' : overview.isError ? '—' : formatNumber(count ?? 0)}
                </span>
              </button>
            );
          })}
          {isExtraView ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-foreground bg-foreground px-3 py-1.5 text-sm font-semibold text-background">
              {EXTRA_VIEW_LABEL[filters.view] ?? filters.view}
              <button type="button" aria-label="Back to Needs action" onClick={() => setView('queue')} className="rounded-full p-0.5 hover:bg-white/20">
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ) : null}
        </div>
      </div>

      <p className="mb-3 flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {VIEW_HELP[filters.view] ?? VIEW_HELP.all}
      </p>

      <FilterBar
        search={
          <SearchInput
            value={filters.q}
            onChange={(v) => update({ q: v })}
            placeholder="Search order #, AWB, customer name, email or phone…"
          />
        }
        activeCount={activeCount}
        onClear={clearNarrowing}
        collapsibleOnMobile
      >
        <Select label="Order status" value={filters.status} options={STATUS_OPTIONS} onChange={(v) => update({ status: v })} />
        <Select label="Payment status" value={filters.paymentStatus} options={PAYMENT_STATUS_OPTIONS} onChange={(v) => update({ paymentStatus: v })} />
        <Select label="Method" value={filters.paymentMethod} options={METHOD_OPTIONS} onChange={(v) => update({ paymentMethod: v })} />
        <Select label="Shipment" value={filters.shipmentStatus} options={SHIPMENT_OPTIONS} onChange={(v) => update({ shipmentStatus: v })} />
        <Select label="Partner" value={filters.partner} options={PARTNER_OPTIONS} onChange={(v) => update({ partner: v })} />
        <Select label="Courier status" value={filters.courierStatus} options={COURIER_STATUS_OPTIONS} onChange={(v) => update({ courierStatus: v })} />
        <Select label="Channel" value={filters.channel} options={CHANNEL_OPTIONS} onChange={(v) => update({ channel: v })} />
        <Select
          label="Warehouse"
          value={filters.warehouseId}
          options={[['', 'All warehouses'], ...(warehouses ?? []).map((w) => [w.id, w.name] as const)]}
          onChange={(v) => update({ warehouseId: v })}
        />
        <FilterField label="From (IST)">
          <input type="date" className={selectClass} value={filters.fromDate} max={filters.toDate || undefined} onChange={(e) => update({ fromDate: e.target.value })} aria-label="From date" />
        </FilterField>
        <FilterField label="To (IST)">
          <input type="date" className={selectClass} value={filters.toDate} min={filters.fromDate || undefined} onChange={(e) => update({ toDate: e.target.value })} aria-label="To date" />
        </FilterField>
        <Select label="Sort" value={filters.sort} options={SORT_OPTIONS} onChange={(v) => update({ sort: v })} />
      </FilterBar>

      <BulkActionBar
        selected={selectedOrders}
        onRun={runBulk}
        onExport={() => exportMut.mutate(selectedOrders.map((o) => o.id))}
        onClear={() => setSelected(new Set())}
        exporting={exportMut.isPending}
        canCancel={can('orders:cancel')}
      />

      {list.isError ? (
        <ErrorState error={list.error} message={getQueryErrorMessage(list.error)} onRetry={() => void list.refetch()} section="Orders" />
      ) : (
        <>
          <div className="min-[1600px]:hidden">
            <div className="mb-2 flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all orders on this page" />
                Select page
              </label>
              {pagination ? <span className="text-muted-foreground">{formatNumber(pagination.total)} orders</span> : null}
            </div>
            <OrderCardList items={items} loading={list.isLoading} selected={selected} onToggle={toggle} emptyMessage={emptyMessage(filters.view, activeCount)} />
            {pagination && pagination.totalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between">
                <Button variant="outline" size="sm" disabled={pagination.page <= 1} onClick={() => update({ page: String(pagination.page - 1) })}>
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button variant="outline" size="sm" disabled={pagination.page >= pagination.totalPages} onClick={() => update({ page: String(pagination.page + 1) })}>
                  Next
                </Button>
              </div>
            ) : null}
          </div>
          <div className="hidden min-[1600px]:block">
            <DataTable
              columns={columns}
              data={items}
              loading={list.isLoading}
              pageSize={PAGE_SIZE}
              layout="fixed"
              stickyHeader
              emptyMessage={emptyMessage(filters.view, activeCount)}
              rowCount={pagination?.total ?? 0}
              pageIndex={(pagination?.page ?? 1) - 1}
              onPageChange={(i) => update({ page: String(i + 1) })}
              sorting={sortToState(filters.sort)}
              onSortingChange={(s) => {
                const first = s[0];
                const keys = first ? SORTABLE[first.id] : undefined;
                update({ sort: keys ? (first!.desc ? keys[1] : keys[0]) : 'newest' });
              }}
            />
          </div>
        </>
      )}
    </>
  );
}

function emptyMessage(view: string, activeCount: number) {
  if (activeCount) return 'No orders match these filters.';
  switch (view) {
    case 'queue':
      return 'Nothing to fulfil — no verified orders are waiting.';
    case 'payment_issues':
      return 'No payment issues. Every open order has a verified payment or COD confirmation.';
    case 'cancelled':
      return 'No cancelled orders.';
    default:
      return 'No orders here yet.';
  }
}

export default function OrdersPage() {
  // useSearchParams needs a Suspense boundary under the App Router.
  return (
    <Suspense fallback={null}>
      <OrdersScreen />
    </Suspense>
  );
}
