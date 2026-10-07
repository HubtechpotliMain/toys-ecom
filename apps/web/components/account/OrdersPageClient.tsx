'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PackageOpen, SearchX } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { useOrders } from '@/hooks/use-orders';
import { PageIntro, Panel, RowList, AccountEmpty, InlineError } from './ui/primitives';
import { OrderListSkeleton } from './ui/skeletons';
import { OrdersToolbar } from './OrdersToolbar';
import { OrderRow } from './OrderRow';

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
  const isFiltered = Boolean(search || status);

  return (
    <>
      <PageIntro title="My orders" description="Track and manage your purchases" backHref="/account" />

      <OrdersToolbar
        search={search}
        status={status}
        sort={sort}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        onStatusChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        onSortChange={setSort}
      />

      {isLoading ? (
        <OrderListSkeleton />
      ) : isError ? (
        <InlineError message="We couldn't load your orders right now.">
          <button
            type="button"
            onClick={() => refetch()}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </InlineError>
      ) : orders.length > 0 ? (
        <>
          <Panel>
            <RowList>
              {orders.map((order) => (
                <OrderRow
                  key={order.id}
                  order={{
                    id: order.id,
                    orderNumber: order.orderNumber,
                    status: order.status,
                    totalAmount: order.totalAmount,
                    createdAt: order.createdAt,
                    items: order.itemsPreview ?? [],
                    itemCount: order.itemCount,
                  }}
                />
              ))}
            </RowList>
          </Panel>
          {total > page * limit && (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" onClick={() => setPage((p) => p + 1)}>
                Load more orders
              </Button>
            </div>
          )}
        </>
      ) : isFiltered ? (
        // A filtered-empty result is not the same message as an empty
        // account, and sending someone with 13 orders to "start shopping"
        // because they mistyped an order number reads as a bug.
        <Panel>
          <AccountEmpty
            icon={SearchX}
            title="No matching orders"
            description="Try a different order number, or clear the filters to see everything."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            }
          />
        </Panel>
      ) : (
        <Panel>
          <AccountEmpty
            icon={PackageOpen}
            title="No orders yet"
            description="Your next favourite toy could be the first one here."
            action={
              <Button asChild>
                <Link href="/products">Start shopping</Link>
              </Button>
            }
          />
        </Panel>
      )}
    </>
  );
}
