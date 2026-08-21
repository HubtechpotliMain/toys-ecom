'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { OrdersToolbar } from '@/components/account/OrdersToolbar';
import { OrderCard } from '@/components/account/OrderCard';
import { EmptyState } from '@/components/common/EmptyState';
import { useOrders } from '@/hooks/use-orders';
import { Button } from '@repo/ui/button';
import { Skeleton } from '@repo/ui/skeleton';
import { ErrorState } from '@repo/ui/empty-state';

function OrdersSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-32 w-full rounded-friendly" />
      ))}
    </div>
  );
}

export function OrdersPageClient() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useOrders({
    page,
    status: status || undefined,
    search: search || undefined,
    sort,
  });

  const orders = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const limit = data?.meta?.limit ?? 20;

  return (
    <>
      <PageHeader title="My Orders" description="View and track your orders" />
      <OrdersToolbar
        search={search}
        status={status}
        sort={sort}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        onStatusChange={(v) => { setStatus(v); setPage(1); }}
        onSortChange={setSort}
      />
      {isLoading ? (
        <OrdersSkeleton />
      ) : isError ? (
        <ErrorState message="We couldn't load your orders right now." onRetry={() => refetch()} />
      ) : orders.length > 0 ? (
        <>
          <div className="space-y-3">
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
          {total > page * limit && (
            <div className="mt-6 flex justify-center">
              <Button variant="outline" onClick={() => setPage((p) => p + 1)}>Load more</Button>
            </div>
          )}
        </>
      ) : (
        <EmptyState title="No orders yet" description="When you place an order, it will appear here." />
      )}
    </>
  );
}
