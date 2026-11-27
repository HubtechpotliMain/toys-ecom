'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle, ExternalLink, History, Keyboard, MoreHorizontal, PackageCheck, Undo2 } from 'lucide-react';
import { ACTION_LABELS, CORRECTION_REASON_MIN, type ManualShipmentStatus } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Skeleton } from '@repo/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@repo/ui/sheet';
import { DetailCard } from '@/components/orders/order-detail-ui';
import { newIdempotencyKey, type ManualShipment } from '@/lib/api/manual-shipping';
import { CopyButton } from './copy-panel';
import { buildStepper, istDateTime } from './manual-shipping-model';
import { PackAndBookDialog } from './pack-and-book-dialog';
import { ReasonDialog, StatusUpdateDialog } from './status-update-dialog';
import { useManualShipping } from './use-manual-shipping';

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/**
 * Order detail → Shipping (manual courier). Rendered only for admins with
 * orders:manual_ship and only while manual_shipping.enabled is on (the API
 * answers 404 otherwise, and the card renders nothing).
 */
export function ManualShippingCard({
  orderId,
  orderStatus,
  items,
  packageText,
}: {
  orderId: string;
  orderStatus: string;
  items: Array<{ id: string; productName: string; quantity: number }>;
  packageText: string | null;
}) {
  const { query, record, book, cancel, undo, correct } = useManualShipping(orderId, true);
  const [bookOpen, setBookOpen] = useState(false);
  const [target, setTarget] = useState<ManualShipmentStatus | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const view = query.data?.enabled ? query.data : null;
  const shipment = view?.shipment?.live ? view.shipment : null;
  const canBook = Boolean(view && !shipment && view.eligibility.ok && !view.otherProviderLive);

  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'b' || e.key === 'B') {
        if (canBook) { e.preventDefault(); setBookOpen(true); }
      } else if (e.key === 'n' || e.key === 'N') {
        if (shipment?.primaryNext) { e.preventDefault(); setTarget(shipment.primaryNext); }
      } else if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, canBook, shipment]);

  if (query.isLoading) {
    return (
      <DetailCard id="manual-shipping" title="Shipping" icon={<PackageCheck className="h-4 w-4" aria-hidden />}>
        <Skeleton className="h-24 w-full" />
      </DetailCard>
    );
  }
  if (!view) return null;

  const lastAt = shipment?.events.filter((e) => e.status && !e.voided && !e.correction).at(-1)?.occurredAt ?? null;
  const prevStatus = shipment?.status ?? 'BOOKED';

  return (
    <DetailCard
      id="manual-shipping"
      title="Shipping"
      icon={<PackageCheck className="h-4 w-4" aria-hidden />}
      action={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={() => setHelpOpen((o) => !o)} aria-label="Keyboard shortcuts" aria-expanded={helpOpen}>
            <Keyboard className="h-4 w-4" aria-hidden />
          </Button>
          {view.shipment ? (
            <Button variant="ghost" size="xs" onClick={() => setAuditOpen(true)}>
              <History className="mr-1 h-4 w-4" aria-hidden /> History
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-3" aria-live="polite">
        {helpOpen ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-[12px]">
            <kbd className="font-mono">B</kbd> Pack &amp; book · <kbd className="font-mono">N</kbd> next status · <kbd className="font-mono">Ctrl/⌘ Enter</kbd> save a dialog · <kbd className="font-mono">?</kbd> this help
          </p>
        ) : null}
        {view.hold ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> On hold: {view.hold.reasonCode.replace(/_/g, ' ')}. Release the hold before booking.
          </p>
        ) : null}

        {!shipment ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-muted-foreground">
              {view.otherProviderLive
                ? `This order already has a ${view.otherProviderLive.provider} booking (${view.otherProviderLive.status}).`
                : view.eligibility.ok
                  ? view.shipment?.status === 'CANCELLED'
                    ? 'The last booking was cancelled. Book it again when the parcel is ready.'
                    : 'Book the parcel on the partner panel, then record it here.'
                  : view.eligibility.message}
            </p>
            <Button onClick={() => setBookOpen(true)} disabled={!canBook}>Pack &amp; book</Button>
          </div>
        ) : (
          <ShipmentBody
            shipment={shipment}
            busy={record.isPending || cancel.isPending || undo.isPending || correct.isPending}
            onNext={(s) => setTarget(s)}
            onCancel={() => setCancelOpen(true)}
            onUndo={() => shipment.undoableEventId && undo.mutate({ eventId: shipment.undoableEventId, key: newIdempotencyKey() })}
            onCorrect={() => setCorrectOpen(true)}
          />
        )}
      </div>

      {view && !shipment ? (
        <PackAndBookDialog
          open={bookOpen}
          onOpenChange={setBookOpen}
          view={view}
          orderStatus={orderStatus}
          items={items}
          packageText={packageText}
          pending={book.isPending}
          onSubmit={(body, key) => book.mutateAsync({ body, key })}
        />
      ) : null}
      {shipment && target ? (
        <StatusUpdateDialog
          open={Boolean(target)}
          onOpenChange={(o) => !o && setTarget(null)}
          target={target}
          current={prevStatus}
          previousAt={lastAt}
          pending={record.isPending}
          onSubmit={(body, key) => record.mutateAsync({ body, key })}
        />
      ) : null}
      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Booking cancelled on the partner panel"
        description="Only before pickup. The order goes back to packed so you can book it again. This does not cancel the order."
        confirmLabel="Cancel booking"
        minLength={3}
        confirmCheckbox="I cancelled this booking on the partner panel"
        pending={cancel.isPending}
        onConfirm={(reason, key) => cancel.mutateAsync({ reason, key })}
      />
      <ReasonDialog
        open={correctOpen}
        onOpenChange={setCorrectOpen}
        title="Correct the latest update"
        description="Super admin only. The update is kept in the history and marked corrected; the shipment and order go back to the previous status."
        confirmLabel="Record correction"
        minLength={CORRECTION_REASON_MIN}
        pending={correct.isPending}
        onConfirm={(reason, key) => (shipment?.correctableEventId ? correct.mutateAsync({ eventId: shipment.correctableEventId, reason, key }) : Promise.resolve())}
      />
      {view.shipment ? <AuditDrawer open={auditOpen} onOpenChange={setAuditOpen} shipment={view.shipment} /> : null}
    </DetailCard>
  );
}

function ShipmentBody({
  shipment,
  busy,
  onNext,
  onCancel,
  onUndo,
  onCorrect,
}: {
  shipment: ManualShipment;
  busy: boolean;
  onNext: (s: ManualShipmentStatus) => void;
  onCancel: () => void;
  onUndo: () => void;
  onCorrect: () => void;
}) {
  const stepper = buildStepper(shipment);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
        <span className="font-semibold">{shipment.partner.displayName}</span>
        <span className="inline-flex items-center gap-1 font-mono">
          {shipment.awb}
          {shipment.awb ? <CopyButton value={shipment.awb} label="AWB" /> : null}
        </span>
        {shipment.trackingUrl ? (
          <a className="inline-flex items-center gap-1 text-primary hover:underline" href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
            Tracking page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : null}
        {shipment.paymentMode === 'COD' ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">COD ₹{shipment.codAmount}</span> : null}
      </div>

      <ol className="grid grid-cols-5 gap-1" aria-label="Shipment progress">
        {stepper.steps.map((s) => (
          <li key={s.status} className="min-w-0 text-center" aria-current={s.state === 'current' ? 'step' : undefined}>
            <div className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full ${s.state === 'done' ? 'bg-emerald-600 text-white' : s.state === 'current' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              {s.state === 'done' ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Circle className="h-3 w-3" aria-hidden />}
            </div>
            <p className="mt-1 truncate text-[11px] font-medium">{s.label}</p>
            <p className="truncate text-[10px] text-muted-foreground">{istDateTime(s.at)}</p>
            <span className="sr-only">{s.state === 'done' ? 'done' : s.state === 'current' ? 'current step' : 'not yet'}</span>
          </li>
        ))}
      </ol>
      {stepper.exception ? (
        <p className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium ${stepper.exception.tone === 'danger' ? 'border border-red-300 bg-red-50 text-red-900' : 'border border-amber-300 bg-amber-50 text-amber-900'}`}>
          <AlertTriangle className="h-4 w-4" aria-hidden /> {stepper.exception.label} {stepper.exception.at ? `· ${istDateTime(stepper.exception.at)}` : ''}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {shipment.primaryNext ? (
          <Button onClick={() => onNext(shipment.primaryNext!)} disabled={busy}>
            {ACTION_LABELS[shipment.primaryNext]}
          </Button>
        ) : (
          <span className="text-[13px] text-muted-foreground">{shipment.statusLabel} — nothing more to record.</span>
        )}
        {shipment.undoableEventId ? (
          <Button variant="outline" onClick={onUndo} disabled={busy}>
            <Undo2 className="mr-1 h-4 w-4" aria-hidden /> Undo last update
          </Button>
        ) : null}
        {shipment.secondaryNext.length || shipment.status === 'BOOKED' || shipment.correctableEventId ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={busy} aria-label="More shipment actions">
                <MoreHorizontal className="h-4 w-4" aria-hidden /> More
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {shipment.secondaryNext.filter((s) => s !== 'CANCELLED').map((s) => (
                <DropdownMenuItem key={s} onSelect={() => onNext(s)} className={s === 'NDR' || s === 'RTO_INITIATED' ? 'text-red-700' : undefined}>
                  {ACTION_LABELS[s]}
                </DropdownMenuItem>
              ))}
              {shipment.status === 'BOOKED' ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onCancel} className="text-red-700">Booking cancelled on panel…</DropdownMenuItem>
                </>
              ) : null}
              {shipment.correctableEventId ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onCorrect}>Correct latest update (super admin)…</DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </>
  );
}

function AuditDrawer({ open, onOpenChange, shipment }: { open: boolean; onOpenChange: (o: boolean) => void; shipment: ManualShipment }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Shipment history</SheetTitle>
          <SheetDescription>Every update, who recorded it and when. Nothing is ever deleted.</SheetDescription>
        </SheetHeader>
        <dl className="mt-3 grid grid-cols-[120px_1fr] gap-y-1 text-[12px]">
          <dt className="text-muted-foreground">Booked</dt><dd>{istDateTime(shipment.bookedAt)}</dd>
          {shipment.costPaid !== null ? (<><dt className="text-muted-foreground">Cost paid</dt><dd>₹{shipment.costPaid}</dd></>) : null}
          {shipment.partnerReference ? (<><dt className="text-muted-foreground">Partner ref</dt><dd>{shipment.partnerReference}</dd></>) : null}
          {shipment.internalNote ? (<><dt className="text-muted-foreground">Internal note</dt><dd>{shipment.internalNote}</dd></>) : null}
          {shipment.cancelReason ? (<><dt className="text-muted-foreground">Cancelled</dt><dd>{shipment.cancelReason}</dd></>) : null}
        </dl>
        <ol className="mt-4 space-y-3">
          {[...shipment.events].reverse().map((e) => (
            <li key={e.id} className={`rounded-lg border px-3 py-2 text-[12px] ${e.voided ? 'opacity-60' : ''}`}>
              <p className="flex items-center justify-between gap-2 font-semibold">
                <span className={e.voided ? 'line-through' : undefined}>{e.label}</span>
                <span className="font-normal text-muted-foreground">{istDateTime(e.occurredAt)}</span>
              </p>
              <p className="text-muted-foreground">
                {e.recordedBy?.name ?? 'Staff'} · recorded {istDateTime(e.recordedAt)}
                {e.notified ? ' · customer notified' : ''}
                {e.voided ? ' · corrected' : ''}
              </p>
              {e.location ? <p>Location: {e.location}</p> : null}
              {e.customerMessage ? <p>Customer saw: “{e.customerMessage}”</p> : null}
              {e.internalNote ? <p>Note: {e.internalNote}</p> : null}
              {e.correction?.reason ? <p>Reason: {e.correction.reason}</p> : null}
            </li>
          ))}
        </ol>
      </SheetContent>
    </Sheet>
  );
}
