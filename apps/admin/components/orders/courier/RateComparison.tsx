'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, RefreshCw, Truck, XCircle } from 'lucide-react';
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
import { courierApi, type PackageState, type ProviderOutcome, type Rate, type RateComparison as Comparison, type RateSort } from '@/lib/api/courier';

const inr = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const SORTS: Array<{ key: RateSort; label: string }> = [
  { key: 'cheapest', label: 'Cheapest' },
  { key: 'fastest', label: 'Fastest' },
  { key: 'provider', label: 'Courier' },
];

/** Minutes + seconds left on a quote, ticking; null when the quote does not expire. */
function useCountdown(expiresAt: string | null) {
  const [left, setLeft] = useState<number | null>(() => (expiresAt ? Date.parse(expiresAt) - Date.now() : null));
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setLeft(Date.parse(expiresAt) - Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  return left;
}

/**
 * Side-by-side quotes from every enabled courier. Nothing is ever chosen for
 * the admin: "cheapest" is a badge, not a default. Booking needs an explicit
 * confirmation that restates the price and the parcel.
 */
export function RateComparison({
  orderId,
  pkg,
  canBook,
  onBooked,
  comparison,
  onComparison,
}: {
  orderId: string;
  pkg: PackageState;
  canBook: boolean;
  onBooked: () => void;
  comparison: Comparison | null;
  onComparison: (c: Comparison | null) => void;
}) {
  const [sort, setSort] = useState<RateSort>('cheapest');
  const [picked, setPicked] = useState<Rate | null>(null);

  const fetchRates = useMutation({
    mutationFn: (s: RateSort) => courierApi.compare(orderId, s),
    onSuccess: (c) => onComparison(c),
  });

  const stale = Boolean(comparison && pkg.saved && comparison.packageHash !== pkg.saved.packageHash);
  const rates = comparison ? orderRates(comparison.rates, sort) : [];
  const bookable = rates.filter((r) => r.ineligibleReasons.length === 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => fetchRates.mutate(sort)} disabled={!pkg.saved || fetchRates.isPending || Boolean(pkg.locked)}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${fetchRates.isPending ? 'animate-spin' : ''}`} aria-hidden />
          {comparison ? 'Refresh rates' : 'Compare shipping rates'}
        </Button>
        {comparison ? (
          <div role="group" aria-label="Sort rates" className="inline-flex overflow-hidden rounded-md border border-input text-xs">
            {SORTS.map((s) => (
              <button key={s.key} type="button" aria-pressed={sort === s.key} onClick={() => setSort(s.key)} className={`px-3 py-1.5 font-medium ${sort === s.key ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                {s.label}
              </button>
            ))}
          </div>
        ) : null}
        {!pkg.saved ? <span className="text-xs text-muted-foreground">Save the package first — rates are quoted for exactly that parcel.</span> : null}
      </div>

      {fetchRates.isError ? (
        <div role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{getQueryErrorMessage(fetchRates.error)}</span>
        </div>
      ) : null}

      {fetchRates.isPending ? <RateSkeleton /> : null}

      {comparison && !fetchRates.isPending ? (
        <>
          <ProviderChips providers={comparison.providers} onRetry={() => fetchRates.mutate(sort)} retrying={fetchRates.isPending} />

          {stale ? (
            <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50">
              The package changed after these rates were fetched. Refresh — these prices are for the old parcel and cannot be booked.
            </div>
          ) : null}

          {comparison.noProviders ? (
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">No courier is switched on. Enable one in Shipping → Providers.</p>
          ) : comparison.allFailed ? (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
              Every courier failed to quote. Check the messages above and retry — the order and package are unchanged.
            </p>
          ) : rates.length === 0 ? (
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">No courier can carry this parcel to {`this PIN code`}. Check the PIN code and parcel size.</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {bookable.length} bookable of {rates.length} · {comparison.isCod ? `COD — courier collects ${inr(comparison.codAmount)}` : 'Prepaid — nothing to collect'} · prices are <strong>quotes</strong>, the booking confirms the final amount.
              </p>
              <ul className="space-y-2">
                {rates.map((r) => (
                  <RateCard
                    key={r.quoteId}
                    rate={r}
                    savings={comparison.savings.byQuote[r.quoteId]}
                    isCheapest={comparison.savings.cheapestQuoteId === r.quoteId}
                    isFastest={comparison.savings.fastestQuoteId === r.quoteId}
                    disabled={stale || !canBook}
                    onSelect={() => setPicked(r)}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      ) : null}

      {picked && comparison ? (
        <ConfirmBooking
          orderId={orderId}
          rate={picked}
          comparison={comparison}
          pkg={pkg}
          onClose={() => setPicked(null)}
          onBooked={() => {
            setPicked(null);
            onComparison(null);
            onBooked();
          }}
        />
      ) : null}
    </div>
  );
}

function orderRates(rates: Rate[], sort: RateSort): Rate[] {
  const bookable = (r: Rate) => r.ineligibleReasons.length === 0;
  const day = (r: Rate) => (r.estimatedDeliveryDate ? Date.parse(r.estimatedDeliveryDate) : r.deliveryDays !== null ? Date.now() + r.deliveryDays * 86_400_000 : Infinity);
  const by: Record<RateSort, (a: Rate, b: Rate) => number> = {
    cheapest: (a, b) => a.totalCharge - b.totalCharge,
    fastest: (a, b) => day(a) - day(b) || a.totalCharge - b.totalCharge,
    delivery: (a, b) => day(a) - day(b) || a.totalCharge - b.totalCharge,
    provider: (a, b) => a.providerName.localeCompare(b.providerName) || a.totalCharge - b.totalCharge,
  };
  return [...rates].sort((a, b) => Number(bookable(b)) - Number(bookable(a)) || by[sort](a, b));
}

function ProviderChips({ providers, onRetry, retrying }: { providers: ProviderOutcome[]; onRetry: () => void; retrying: boolean }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Courier responses">
      {providers.map((p) => (
        <li key={p.provider} className="flex items-center gap-1.5 rounded-full border border-black/[0.08] px-2.5 py-1 text-xs">
          {p.status === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> : p.status === 'error' ? <XCircle className="h-3.5 w-3.5 text-red-600" aria-hidden /> : <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />}
          <span className="font-medium">{p.name}</span>
          <span className="text-muted-foreground">
            {p.status === 'ok' ? `${p.rateCount} option${p.rateCount === 1 ? '' : 's'} · ${(p.durationMs / 1000).toFixed(1)}s` : p.message}
          </span>
          {p.status === 'error' ? (
            <button type="button" className="font-medium text-primary hover:underline disabled:opacity-50" onClick={onRetry} disabled={retrying}>
              Retry
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function RateCard({
  rate, savings, isCheapest, isFastest, disabled, onSelect,
}: {
  rate: Rate;
  savings?: { vsNextCheapest: number | null; vsMostExpensive: number | null; vsCheapest: number };
  isCheapest: boolean;
  isFastest: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const [open, setOpen] = useState(false);
  const left = useCountdown(rate.expiresAt);
  const expired = left !== null && left <= 0;
  const blocked = rate.ineligibleReasons.length > 0 || expired;
  const parts: Array<[string, number | null]> = [
    ['Base freight', rate.baseCharge],
    ['Fuel surcharge', rate.fuelSurcharge],
    ['COD charge', rate.codCharge],
    ['Other charges', rate.otherCharges],
    ['GST (itemised by courier)', rate.gst],
  ];
  const shown = parts.filter(([, v]) => v !== null && v !== 0);

  return (
    <li className={`rounded-xl border p-3 ${blocked ? 'border-black/[0.06] bg-muted/40 opacity-80' : 'border-black/[0.1] bg-card'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Truck className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="text-sm font-semibold">{rate.courierName}</span>
            {rate.serviceName ? <span className="text-xs text-muted-foreground">· {rate.serviceName}</span> : null}
            <Badge variant="neutral">{rate.providerName}</Badge>
            {isCheapest && !blocked ? <Badge variant="success">Cheapest</Badge> : null}
            {isFastest && !blocked ? <Badge variant="info">Fastest</Badge> : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {rate.estimatedDeliveryDate ? `Delivery by ${new Date(rate.estimatedDeliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'Delivery date not provided'}
            {rate.deliveryDays !== null ? ` · ~${rate.deliveryDays} day${rate.deliveryDays === 1 ? '' : 's'}` : ''}
            {rate.codSupported === true ? ' · COD ✓' : rate.codSupported === false ? ' · no COD' : ''}
            {rate.pickupAvailable === true ? ' · pickup ✓' : rate.pickupAvailable === false ? ' · no pickup' : ''}
          </p>
          {savings && !blocked && savings.vsNextCheapest !== null && savings.vsNextCheapest > 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Est. {inr(savings.vsNextCheapest)} less than the next option{savings.vsMostExpensive && savings.vsMostExpensive > savings.vsNextCheapest ? `, ${inr(savings.vsMostExpensive)} less than the dearest` : ''} — an estimate from quotes, not realised savings.
            </p>
          ) : null}
          {left !== null ? (
            <p className={`text-xs ${expired || left < 120_000 ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'}`}>
              <Clock className="mr-1 inline h-3 w-3" aria-hidden />
              {expired ? 'Quote expired — refresh rates' : `Quote valid for ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`}
            </p>
          ) : null}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold tabular-nums">{inr(rate.totalCharge)}</p>
          <p className="text-[11px] text-muted-foreground">quoted · {rate.totalIncludesGst === null ? 'GST treatment not stated' : rate.totalIncludesGst ? 'incl. GST' : 'excl. GST'}</p>
          <Button size="sm" className="mt-1.5" disabled={blocked || disabled} onClick={onSelect}>
            Select
          </Button>
        </div>
      </div>

      {rate.ineligibleReasons.length ? (
        <ul className="mt-2 list-disc pl-5 text-xs text-red-700 dark:text-red-300">
          {rate.ineligibleReasons.map((x) => <li key={x}>{x}</li>)}
        </ul>
      ) : null}
      {rate.warnings.length ? (
        <ul className="mt-2 list-disc pl-5 text-xs text-amber-800 dark:text-amber-300">
          {rate.warnings.map((x) => <li key={x}>{x}</li>)}
        </ul>
      ) : null}

      <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /> Price and weight breakdown
      </button>
      {open ? (
        <div className="mt-2 grid gap-3 text-xs sm:grid-cols-2">
          <dl className="space-y-1">
            {shown.length ? shown.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{inr(v)}</dd></div>
            )) : <p className="text-muted-foreground">The courier gave only a total.</p>}
            <div className="flex justify-between gap-3 border-t pt-1 font-semibold"><dt>Courier total (quoted)</dt><dd className="tabular-nums">{inr(rate.totalCharge)}</dd></div>
            {rate.rtoCharge !== null ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">RTO charge if returned</dt><dd className="tabular-nums">{inr(rate.rtoCharge)}</dd></div> : null}
          </dl>
          <ChargeableBox rate={rate} />
        </div>
      ) : null}
    </li>
  );
}

function ChargeableBox({ rate }: { rate: Rate }) {
  const c = rate.chargeable;
  return (
    <div className="space-y-1 rounded-md bg-muted p-2.5">
      <p className="font-semibold">Why this weight is billed</p>
      <dl className="space-y-0.5">
        <Row k="Actual weight" v={`${c.actualKg} kg`} />
        <Row k={`Volumetric (÷ ${c.divisor})`} v={`${c.volumetricKg} kg`} />
        <Row k="Billable" v={`${c.billableKg} kg (${c.basis})`} />
        <Row k={`Rounded (${c.slabKg} kg slabs)`} v={`${c.chargeableKg} kg`} />
        <Row k="Courier reported" v={c.courierReportedKg !== null ? `${c.courierReportedKg} kg` : 'not provided'} />
      </dl>
      <p className="text-muted-foreground">{c.explanation}</p>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>
);

function ConfirmBooking({
  orderId, rate, comparison, pkg, onClose, onBooked,
}: { orderId: string; rate: Rate; comparison: Comparison; pkg: PackageState; onClose: () => void; onBooked: () => void }) {
  const [ok, setOk] = useState(false);
  const [pref, setPref] = useState<'ANY' | 'A4' | 'THERMAL_4X6'>('ANY');
  const [error, setError] = useState<string | null>(null);
  const p = pkg.saved?.packages[0];
  const book = useMutation({
    mutationFn: () => courierApi.book(orderId, { quoteId: rate.quoteId, expectedTotal: rate.totalCharge, labelPreference: pref }),
    onSuccess: onBooked,
    onError: (e) => setError(getQueryErrorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !book.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm booking</DialogTitle>
          <DialogDescription>This books a real shipment with {rate.providerName}. It cannot be undone from here once picked up.</DialogDescription>
        </DialogHeader>
        <dl className="space-y-1.5 text-sm">
          <Line k="Courier" v={`${rate.courierName}${rate.serviceName ? ` · ${rate.serviceName}` : ''}`} />
          <Line k="Quoted price" v={inr(rate.totalCharge)} strong />
          <Line k="Parcel" v={p ? `${(p.weightGrams / 1000).toFixed(3)} kg · ${p.lengthCm}×${p.widthCm}×${p.heightCm} cm` : '—'} />
          <Line k="Billed as" v={`${rate.chargeable.chargeableKg} kg (${rate.chargeable.basis})`} />
          <Line k="Payment" v={comparison.isCod ? `COD — collect ${inr(comparison.codAmount)}` : 'Prepaid — nothing to collect'} strong={comparison.isCod} />
        </dl>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Label size</span>
          <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={pref} onChange={(e) => setPref(e.target.value as typeof pref)}>
            <option value="ANY">Courier default (PDF preferred)</option>
            <option value="A4">A4 sheet</option>
            <option value="THERMAL_4X6">4×6 in thermal</option>
          </select>
        </label>
        <p className="text-xs text-muted-foreground">The final amount is confirmed by {rate.providerName} when the shipment is created and may differ slightly from this quote.</p>
        <label className="flex items-start gap-2 text-sm font-medium">
          <input type="checkbox" className="mt-1" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          The weight and size above match the parcel I packed.
        </label>
        {error ? (
          <div role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{error}</span>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={book.isPending}>Back</Button>
          <Button onClick={() => { setError(null); book.mutate(); }} disabled={!ok || book.isPending}>
            {book.isPending ? 'Booking…' : `Book with ${rate.providerName}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
const Line = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className={`text-right tabular-nums ${strong ? 'font-semibold' : ''}`}>{v}</dd></div>
);

function RateSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Fetching rates">
      {[0, 1].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />)}
    </div>
  );
}
