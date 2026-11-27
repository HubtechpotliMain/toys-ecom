'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Search, PackageSearch, Loader2, Truck, ExternalLink, Package } from 'lucide-react';
import {
  ContentPageShell,
  SectionHeading,
  StepList,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';
import { useAuth } from '@/hooks/use-auth';
import { orderApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { formatDateTime, cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { CopyButton } from '@/components/common/CopyButton';
import type { OrderSummary } from '@repo/types';
import type { GuestOrderTracking } from '@/lib/api-types';
import { OrderProgress } from '@/components/account/OrderProgress';

const TIMELINE = [
  { title: 'Order placed', description: 'We confirm payment and reserve inventory.' },
  { title: 'Packed at the station', description: 'Your toys are quality-checked and packed.' },
  { title: 'Out for delivery', description: 'Courier partner is on the way to your address.' },
  { title: 'Delivered', description: 'Journey complete — time to play.' },
];

const STATUS_LABEL: Record<string, string> = {
  pending: 'Preparing shipment',
  label_generated: 'Label generated',
  picked_up: 'Picked up',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  rto: 'Returned to origin',
  cancelled: 'Cancelled',
};

type SearchStatus = 'idle' | 'searching' | 'not-found' | 'multiple' | 'error' | 'found';

export function TrackOrderClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasHydrated, isAuthenticated } = useAuth();

  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') ?? '');
  const [contact, setContact] = useState('');
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<OrderSummary[]>([]);
  const [result, setResult] = useState<GuestOrderTracking | null>(null);
  const autoSearched = useRef(false);

  // Signed-in path — same account the order was placed on, so an order
  // number alone is enough; jumps straight to the real order detail/tracking
  // page rather than showing a second copy of the same info here.
  const runAuthedSearch = async (rawOrderNumber: string) => {
    const query = rawOrderNumber.trim();
    if (!query) return;

    setStatus('searching');
    setMatches([]);
    try {
      const res = await orderApi.getOrders('', { search: query, limit: 5 });
      const results = res.data ?? [];
      const exact = results.find((o) => o.orderNumber.toLowerCase() === query.toLowerCase());

      if (exact) {
        router.push(`/account/orders/${exact.id}`);
      } else if (results.length === 1) {
        router.push(`/account/orders/${results[0]!.id}`);
      } else if (results.length > 1) {
        setMatches(results);
        setStatus('multiple');
      } else {
        setStatus('not-found');
      }
    } catch {
      setStatus('error');
    }
  };

  // Logged-out path — a real, working guest lookup (order number + the
  // phone/email it was placed with) against a public, rate-limited endpoint.
  // Renders the result right here rather than redirecting anywhere, since a
  // guest has no account page to redirect to.
  const runGuestSearch = async (rawOrderNumber: string, rawContact: string) => {
    const query = rawOrderNumber.trim();
    const contactQuery = rawContact.trim();
    if (!query || !contactQuery) return;

    setStatus('searching');
    setResult(null);
    setErrorMessage(null);
    try {
      const res = await orderApi.trackGuest(query, contactQuery);
      setResult(res.data ?? null);
      setStatus('found');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setErrorMessage(err.message);
        setStatus('not-found');
      } else {
        setStatus('error');
      }
    }
  };

  // After a visitor follows a login link with the order number still in the
  // URL, resume the (authenticated) search automatically instead of making
  // them retype it.
  useEffect(() => {
    const queryOrder = searchParams.get('order');
    if (hasHydrated && isAuthenticated && queryOrder && !autoSearched.current) {
      autoSearched.current = true;
      void runAuthedSearch(queryOrder);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, isAuthenticated]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      void runAuthedSearch(orderNumber);
    } else {
      void runGuestSearch(orderNumber, contact);
    }
  };

  const searching = status === 'searching';

  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Track your order"
      description="Enter your order number to see where your toy adventure is right now."
      breadcrumbLabel="Track Order"
      accent="track"
      related={HELP_RELATED.filter((l) => l.href !== '/track-order')}
    >
      <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading
          title="Find your shipment"
          description={
            hasHydrated && !isAuthenticated
              ? 'Enter the order number and the phone or email you used at checkout.'
              : 'Enter the order number from your confirmation email or SMS.'
          }
        />

        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label htmlFor="orderNumber" className="text-sm font-semibold text-foreground">
              Order number
            </label>
            <input
              id="orderNumber"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. KJ-104829"
              className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-spark-400"
            />
          </div>

          {hasHydrated && !isAuthenticated && (
            <div className="space-y-2">
              <label htmlFor="contact" className="text-sm font-semibold text-foreground">
                Phone or email
              </label>
              <input
                id="contact"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Used at checkout"
                className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-spark-400"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={searching}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0B1220] px-8 text-sm font-semibold text-white transition hover:bg-[#161f2e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}
              Track order
            </button>
          </div>
        </form>

        {hasHydrated && !isAuthenticated && (
          <p className="mt-4 text-xs text-muted-foreground">
            Have an account?{' '}
            <Link
              href={`/login?redirect=${encodeURIComponent(orderNumber ? `/track-order?order=${encodeURIComponent(orderNumber)}` : '/track-order')}`}
              className="font-semibold text-foreground underline-offset-4 hover:underline"
            >
              Sign in
            </Link>{' '}
            to see your full order history.
          </p>
        )}

        {status === 'found' && result && <GuestTrackingResult result={result} />}

        {status === 'not-found' && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-dashed border-border bg-[#FFF8DC]/70 p-5">
            <PackageSearch className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-sm font-medium text-foreground">
                {errorMessage ?? `We couldn't find an order matching "${orderNumber}" on your account.`}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Double-check the details, or{' '}
                <Link href="/support" className="font-semibold text-foreground underline-offset-4 hover:underline">
                  contact support
                </Link>
                .
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <p className="mt-6 text-sm font-medium text-destructive" role="alert">
            Something went wrong looking that up. Please try again in a moment.
          </p>
        )}

        {status === 'multiple' && matches.length > 0 && (
          <div className="mt-6 space-y-2">
            <p className="text-sm font-medium text-foreground">
              A few orders matched — pick the right one:
            </p>
            {matches.map((order) => (
              <Link
                key={order.id}
                href={`/account/orders/${order.id}`}
                className="flex items-center justify-between rounded-xl border border-border/70 p-3 text-sm transition hover:bg-muted/50"
              >
                <span className="font-medium">#{order.orderNumber}</span>
                <span className="text-muted-foreground">{formatDateTime(order.createdAt)}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="mt-12">
        <SectionHeading title="What the timeline looks like" />
        <StepList steps={TIMELINE} />
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        Need help with a delayed shipment?{' '}
        <Link href="/support" className="font-semibold text-foreground underline-offset-4 hover:underline">
          Contact customer support
        </Link>
        .
      </p>
    </ContentPageShell>
  );
}

/** Guest tracking result — order number + tracking number are both
 * one-tap-copyable, and each item shown is what was actually ordered
 * (image + name), not a generic "your order is on the way" placeholder. */
export function GuestTrackingResult({ result }: { result: GuestOrderTracking }) {
  // The unified shipment (manual shipping on) carries the customer label; the legacy one is mapped.
  const statusLabel = result.shipment?.statusLabel ?? (result.shipment?.status ? STATUS_LABEL[result.shipment.status] ?? result.shipment.status : null);
  const unified = Boolean(result.shipment?.statusLabel);

  return (
    <div className="mt-6 space-y-4 rounded-2xl border border-border/70 bg-muted/20 p-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border bg-white px-3 py-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Order number</p>
          <p className="truncate font-mono text-sm font-semibold">{result.orderNumber}</p>
        </div>
        <CopyButton value={result.orderNumber} label="order number" />
      </div>

      {result.tracking ? (
        <div className="rounded-lg border bg-white p-3">
          <OrderProgress tracking={result.tracking} />
        </div>
      ) : null}

      {result.shipment?.awbCode && (
        <div className="flex items-center justify-between gap-3 rounded-lg border bg-white px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Tracking number</p>
            <p className="truncate font-mono text-sm font-semibold">{result.shipment.awbCode}</p>
          </div>
          <CopyButton value={result.shipment.awbCode} label="tracking number" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {result.shipment?.courierName && (
          <span>
            <span className="text-muted-foreground">Courier:</span> {result.shipment.courierName}
          </span>
        )}
        {statusLabel && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-semibold capitalize',
              result.shipment?.status === 'delivered'
                ? 'bg-success/15 text-success'
                : result.shipment?.status === 'rto' || result.shipment?.status === 'cancelled'
                  ? 'bg-destructive/15 text-destructive'
                  : 'bg-primary/10 text-primary',
            )}
          >
            {statusLabel}
          </span>
        )}
        {result.shipment?.trackingUrl && (
          <a
            href={result.shipment.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
          >
            {unified && result.shipment.courierName ? `Track on ${result.shipment.courierName}` : 'Track on courier site'} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
        {!result.shipment && (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Truck className="h-4 w-4" aria-hidden /> Preparing for shipment
          </span>
        )}
      </div>

      {result.shipment?.events?.length ? (
        <ol className="space-y-2 border-t pt-4" aria-label="Shipment updates">
          {result.shipment.events.map((e, i) => (
            <li key={`${e.occurredAt}-${i}`} className="text-sm">
              <p className={i === 0 ? 'font-semibold' : 'text-muted-foreground'}>{e.label}</p>
              {e.message || e.location ? (
                <p className="text-xs text-muted-foreground">{[e.message, e.location ? `Location: ${e.location}` : null].filter(Boolean).join(' · ')}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">{formatDateTime(e.occurredAt)}</p>
            </li>
          ))}
        </ol>
      ) : null}

      {result.items.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">In this order</p>
          {result.items.map((item, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-white">
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt={item.productName}
                    fill
                    className="object-cover"
                    sizes="48px"
                    unoptimized={!isOptimizableImageHost(item.imageUrl)}
                  />
                ) : (
                  <Package className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" aria-hidden />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.productName}</p>
                <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
