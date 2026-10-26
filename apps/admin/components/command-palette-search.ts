'use client';

import { useEffect, useRef, useState } from 'react';
import { customersApi, ordersApi, plmApi, type OrderListItem } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';

export type RecordKind = 'product' | 'order' | 'customer';

export interface RecordResult {
  key: string;
  kind: RecordKind;
  title: string;
  subtitle?: string;
  href: string;
}

export interface RecordGroup {
  kind: RecordKind;
  label: string;
  status: 'loading' | 'ready' | 'error' | 'forbidden';
  items: RecordResult[];
}

const LIMIT = 5;
const DEBOUNCE_MS = 250;
const MIN_CHARS = 2;

/**
 * Which record searches this admin may run, by permission. This only decides
 * what the palette ASKS for — every endpoint enforces its own permission
 * server-side, and a 403 shows as "No access" rather than leaking anything.
 */
export function recordSearchesFor(can: (p: string) => boolean): Array<{ kind: RecordKind; label: string }> {
  const out: Array<{ kind: RecordKind; label: string }> = [];
  if (can('plm:read')) out.push({ kind: 'product', label: 'Products' });
  if (can('orders:read')) out.push({ kind: 'order', label: 'Orders' });
  if (can('customers:read')) out.push({ kind: 'customer', label: 'Customers' });
  return out;
}

async function fetchKind(kind: RecordKind, q: string, signal: AbortSignal): Promise<RecordResult[]> {
  if (kind === 'product') {
    const res = await plmApi.search({ q, limit: LIMIT, page: 1 }, { signal });
    const payload = res.data as
      | Array<{ id: string; name: string; status?: string; sku?: string | null }>
      | { data?: Array<{ id: string; name: string; status?: string; sku?: string | null }> }
      | undefined;
    const rows = Array.isArray(payload) ? payload : (payload?.data ?? []);
    return rows.slice(0, LIMIT).map((p) => ({
      key: `product-${p.id}`,
      kind,
      title: p.name,
      subtitle: [p.sku, p.status].filter(Boolean).join(' · ') || undefined,
      href: `/products/${p.id}`,
    }));
  }
  if (kind === 'order') {
    const res = await ordersApi.list({ q, limit: LIMIT, page: 1 }, { signal });
    const payload = res.data as { items?: OrderListItem[] } | undefined;
    return (payload?.items ?? []).slice(0, LIMIT).map((o) => ({
      key: `order-${o.id}`,
      kind,
      title: o.orderNumber,
      subtitle: [o.customerName, formatCurrency(o.totalAmount), o.status.replace(/_/g, ' ')].filter(Boolean).join(' · '),
      href: `/orders/${o.id}`,
    }));
  }
  const res = await customersApi.list({ q, limit: LIMIT, page: 1 }, { signal });
  const payload = res.data as
    | { items?: Array<{ id: string; email: string; firstName?: string; lastName?: string; orderCount?: number }> }
    | undefined;
  return (payload?.items ?? []).slice(0, LIMIT).map((c) => {
    const name = `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim();
    return {
      key: `customer-${c.id}`,
      kind,
      title: name || c.email,
      subtitle: [name ? c.email : null, c.orderCount ? `${c.orderCount} orders` : null].filter(Boolean).join(' · ') || undefined,
      // There is no customer detail page; the list filtered to this customer is the closest.
      href: `/customers?q=${encodeURIComponent(c.email)}`,
    };
  });
}

function isForbidden(err: unknown) {
  const status = (err as { status?: number; response?: { status?: number } })?.status ??
    (err as { response?: { status?: number } })?.response?.status;
  return status === 403 || status === 401;
}

/** Debounced, abortable search across the record types this admin may read. */
export function useRecordSearch(query: string, enabled: boolean, kinds: Array<{ kind: RecordKind; label: string }>) {
  const [groups, setGroups] = useState<RecordGroup[]>([]);
  const seq = useRef(0);
  const kindsKey = kinds.map((k) => k.kind).join(',');

  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < MIN_CHARS || !kinds.length) {
      seq.current += 1;
      setGroups([]);
      return;
    }
    const mine = ++seq.current;
    const controller = new AbortController();
    setGroups(kinds.map((k) => ({ ...k, status: 'loading', items: [] })));
    const timer = setTimeout(() => {
      for (const k of kinds) {
        fetchKind(k.kind, q, controller.signal)
          .then((items) => {
            if (mine !== seq.current) return;
            setGroups((prev) => prev.map((g) => (g.kind === k.kind ? { ...g, status: 'ready', items } : g)));
          })
          .catch((err) => {
            if (mine !== seq.current || controller.signal.aborted) return;
            const status = isForbidden(err) ? 'forbidden' : 'error';
            setGroups((prev) => prev.map((g) => (g.kind === k.kind ? { ...g, status, items: [] } : g)));
          });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // kindsKey stands in for `kinds` (a fresh array each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, enabled, kindsKey]);

  return groups;
}
