'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Copy, Download, ExternalLink, Printer, RefreshCw } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { getQueryErrorMessage } from '@/lib/api-client';
import { courierApi, type ActiveShipment } from '@/lib/api/courier';

const inr = (n: number | null) => (n === null ? '—' : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

const STATUS_TONE: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  DELIVERED: 'success',
  OUT_FOR_DELIVERY: 'info',
  IN_TRANSIT: 'info',
  PICKED_UP: 'info',
  BOOKED: 'neutral',
  LABEL_GENERATED: 'neutral',
  PICKUP_SCHEDULED: 'neutral',
  NDR: 'warning',
  DELIVERY_FAILED: 'warning',
  RTO_INITIATED: 'warning',
  RTO_IN_TRANSIT: 'warning',
  RTO_DELIVERED: 'danger',
  BOOKING_UNCERTAIN: 'danger',
  CANCELLED: 'danger',
};
const label = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/** The booked shipment: costs, the courier's original label, tracking and the ways out. */
export function ShipmentCard({
  shipment,
  canEdit,
  cancelOpen,
  onCancelOpenChange,
  onChanged,
}: {
  shipment: ActiveShipment;
  canEdit: boolean;
  cancelOpen: boolean;
  onCancelOpenChange: (o: boolean) => void;
  onChanged: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const sync = useMutation({ mutationFn: () => courierApi.sync(shipment.id), onSuccess: onChanged });
  const isLegacy = shipment.provider === 'shiprocket';
  const uncertain = shipment.status === 'BOOKING_UNCERTAIN';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={STATUS_TONE[shipment.status] ?? 'neutral'}>{label(shipment.status)}</Badge>
        <span className="text-sm font-semibold">{shipment.carrierName ?? 'Courier'}</span>
        {shipment.serviceName ? <span className="text-xs text-muted-foreground">· {shipment.serviceName}</span> : null}
        {shipment.trackingId ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-xs"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shipment.trackingId!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch { /* clipboard blocked: the id is still on screen */ }
            }}
            aria-label={`Copy tracking number ${shipment.trackingId}`}
          >
            {shipment.trackingId} <Copy className="h-3 w-3" aria-hidden /> {copied ? 'Copied' : ''}
          </button>
        ) : null}
      </div>

      {uncertain ? <UncertainPanel shipment={shipment} canEdit={canEdit} onChanged={onChanged} /> : null}

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Money k="Quoted" v={shipment.quotedTotal} hint="Price shown when you chose it" />
        <Money k="Confirmed at booking" v={shipment.confirmedTotal} hint="What the courier confirmed" />
        <Money k="Invoiced" v={shipment.invoicedTotal} hint="What the courier actually billed" />
        <div>
          <dt className="text-xs text-muted-foreground">Payment</dt>
          <dd className="font-semibold">{shipment.paymentMode === 'COD' ? `COD · collect ${inr(shipment.codAmount)}` : 'Prepaid'}</dd>
        </div>
      </dl>

      {isLegacy ? (
        <div className="flex flex-wrap gap-3 text-xs">
          {shipment.labelUrl ? <ExtLink href={shipment.labelUrl}>Shipping label</ExtLink> : <span className="text-muted-foreground">Generate the label from the fulfilment steps above.</span>}
          {shipment.trackingUrl ? <ExtLink href={shipment.trackingUrl}>Track shipment</ExtLink> : null}
        </div>
      ) : shipment.labelAvailable || shipment.documents.length ? (
        <LabelViewer shipmentId={shipment.id} trackingId={shipment.trackingId} />
      ) : !uncertain ? (
        <LabelViewer shipmentId={shipment.id} trackingId={shipment.trackingId} recoverable />
      ) : null}

      <Timeline shipment={shipment} onSync={() => sync.mutate()} syncing={sync.isPending} syncError={sync.isError ? getQueryErrorMessage(sync.error) : null} canSync={!isLegacy} />

      {canEdit && shipment.cancellable ? (
        <Button variant="outline" size="sm" onClick={() => onCancelOpenChange(true)}>
          Cancel booking
        </Button>
      ) : null}
      {isLegacy && canEdit ? (
        <p className="text-xs text-muted-foreground">
          Shiprocket bookings are cancelled in the Shiprocket dashboard; this order picks the change up automatically.
        </p>
      ) : null}

      <CancelDialog open={cancelOpen} onOpenChange={onCancelOpenChange} shipmentId={shipment.id} onDone={onChanged} />
    </div>
  );
}

function Money({ k, v, hint }: { k: string; v: number | null; hint: string }) {
  return (
    <div title={hint}>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className={`font-semibold tabular-nums ${v === null ? 'text-muted-foreground' : ''}`}>{inr(v)}</dd>
    </div>
  );
}

const ExtLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
    {children} <ExternalLink className="h-3 w-3" aria-hidden />
  </a>
);

function LabelViewer({ shipmentId, trackingId, recoverable }: { shipmentId: string; trackingId: string | null; recoverable?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const q = useQuery({ queryKey: ['courier', 'label', shipmentId], queryFn: () => courierApi.label(shipmentId), staleTime: 5 * 60_000, retry: false });
  const [url, setUrl] = useState<string | null>(null);
  const [zpl, setZpl] = useState<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    if (q.data.format === 'ZPL') {
      void q.data.blob.text().then(setZpl);
      return;
    }
    const u = URL.createObjectURL(q.data.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [q.data]);

  const print = () => {
    try {
      frame.current?.contentWindow?.focus();
      frame.current?.contentWindow?.print();
    } catch {
      if (url) window.open(url, '_blank', 'noopener');
    }
  };

  if (q.isLoading) return <div className="h-40 animate-pulse rounded-lg bg-muted" aria-busy="true" aria-label="Loading label" />;
  if (q.isError) {
    return (
      <div role="alert" className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{getQueryErrorMessage(q.error)}</p>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>Try again</Button>
        {recoverable ? <p className="text-xs">The booking exists. Retrying re-downloads the same label from the courier — it never books again.</p> : null}
      </div>
    );
  }
  const data = q.data!;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">Courier original · {data.format}</Badge>
        {data.source === 'provider' ? <span className="text-xs text-amber-700 dark:text-amber-300">Re-fetched from the courier</span> : null}
        <div className="ml-auto flex gap-2">
          {data.format !== 'ZPL' ? (
            <Button size="sm" onClick={print}><Printer className="mr-1 h-3.5 w-3.5" aria-hidden />Print</Button>
          ) : null}
          <Button size="sm" variant="outline" asChild={false} onClick={() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(data.blob);
            a.download = data.filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          }}>
            <Download className="mr-1 h-3.5 w-3.5" aria-hidden />Download
          </Button>
        </div>
      </div>
      {data.format === 'PDF' && url ? (
        <iframe ref={frame} src={url} title={`Shipping label ${trackingId ?? ''}`} className="h-[460px] w-full rounded-lg border" />
      ) : data.format === 'PNG' && url ? (
        <iframe ref={frame} srcDoc={`<html><body style="margin:0;display:grid;place-items:center"><img src="${url}" style="max-width:100%"/></body></html>`} title={`Shipping label ${trackingId ?? ''}`} className="h-[460px] w-full rounded-lg border bg-white" />
      ) : (
        <div className="space-y-1 rounded-md bg-muted p-3 text-xs">
          <p className="font-medium">ZPL thermal label</p>
          <p className="text-muted-foreground">This is printer code for a Zebra-type label printer, not a picture. Download it and send it to the printer. Book with the “A4” or “4×6” PDF option if you print on a normal printer.</p>
          {zpl ? <details><summary className="cursor-pointer">Show code</summary><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all">{zpl}</pre></details> : null}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Exactly as issued by the courier — never edited. Reprinting does not create a new booking.</p>
    </div>
  );
}

function Timeline({ shipment, onSync, syncing, syncError, canSync }: { shipment: ActiveShipment; onSync: () => void; syncing: boolean; syncError: string | null; canSync: boolean }) {
  return (
    <section aria-label="Tracking" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Tracking</h3>
        {canSync ? (
          <Button size="sm" variant="ghost" onClick={onSync} disabled={syncing}>
            <RefreshCw className={`mr-1 h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden />Update now
          </Button>
        ) : null}
      </div>
      {shipment.trackingSyncError || syncError ? (
        <p className="text-xs text-red-700 dark:text-red-300">Last tracking update failed: {syncError ?? shipment.trackingSyncError}</p>
      ) : null}
      {shipment.events.length ? (
        <ol className="space-y-2 border-l pl-4">
          {shipment.events.map((e, i) => (
            <li key={`${e.code}-${e.at}-${i}`} className="relative text-sm">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden />
              <p className="font-medium">{e.status ? label(e.status) : e.description ?? e.code}</p>
              <p className="text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}{e.location ? ` · ${e.location}` : ''}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          No scans yet. {canSync ? 'Tracking is checked automatically every 30 minutes' : 'Updates arrive from the courier automatically'}
          {shipment.lastTrackedAt ? ` (last checked ${new Date(shipment.lastTrackedAt).toLocaleTimeString()})` : ''}.
        </p>
      )}
    </section>
  );
}

function CancelDialog({ open, onOpenChange, shipmentId, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; shipmentId: string; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => courierApi.cancel(shipmentId, reason.trim()),
    onSuccess: () => { onOpenChange(false); setReason(''); onDone(); },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !cancel.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel this booking?</DialogTitle>
          <DialogDescription>
            The courier cancels the shipment and its label stops working. You can then correct the package and book again. Any label already printed must be thrown away.
          </DialogDescription>
        </DialogHeader>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reason</span>
          <input className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Wrong weight entered" />
        </label>
        {error ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={cancel.isPending}>Keep booking</Button>
          <Button variant="destructive" disabled={reason.trim().length < 3 || cancel.isPending} onClick={() => { setError(null); cancel.mutate(); }}>
            {cancel.isPending ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UncertainPanel({ shipment, canEdit, onChanged }: { shipment: ActiveShipment; canEdit: boolean; onChanged: () => void }) {
  const [mode, setMode] = useState<'RELEASE' | 'ATTACH'>('RELEASE');
  const [reason, setReason] = useState('');
  const [shipId, setShipId] = useState('');
  const [tracking, setTracking] = useState('');
  const [error, setError] = useState<string | null>(null);
  const resolve = useMutation({
    mutationFn: () => courierApi.resolve(shipment.id, { action: mode, reason: reason.trim(), providerShipmentId: shipId.trim() || undefined, trackingId: tracking.trim() || undefined }),
    onSuccess: onChanged,
    onError: (e) => setError(getQueryErrorMessage(e)),
  });
  const input = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
  return (
    <div role="alert" className="space-y-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-950 dark:border-red-800 dark:bg-red-950 dark:text-red-50">
      <p className="flex items-start gap-2 font-semibold"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Booking outcome unknown — do not book again yet</p>
      <p className="text-xs">{shipment.uncertainReason ?? 'The courier did not confirm whether the shipment was created.'} Look for a shipment for this order in the courier&apos;s own portal, then tell us what you found.</p>
      {canEdit ? (
        <div className="space-y-2">
          <div role="radiogroup" aria-label="What did you find?" className="space-y-1 text-xs">
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'RELEASE'} onChange={() => setMode('RELEASE')} /> No shipment exists for this order</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'ATTACH'} onChange={() => setMode('ATTACH')} /> A shipment exists — attach it</label>
          </div>
          {mode === 'ATTACH' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={input} placeholder="Shipment id" value={shipId} onChange={(e) => setShipId(e.target.value)} aria-label="Courier shipment id" />
              <input className={input} placeholder="Tracking / AWB number" value={tracking} onChange={(e) => setTracking(e.target.value)} aria-label="Tracking number" />
            </div>
          ) : null}
          <input className={input} placeholder="What did you check? (e.g. searched Amazon portal by order number)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} aria-label="What you checked" />
          {error ? <p className="text-xs">{error}</p> : null}
          <Button size="sm" disabled={reason.trim().length < 5 || (mode === 'ATTACH' && !shipId.trim()) || resolve.isPending} onClick={() => { setError(null); resolve.mutate(); }}>
            {resolve.isPending ? 'Saving…' : mode === 'RELEASE' ? 'Confirm nothing was booked' : 'Attach this shipment'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
