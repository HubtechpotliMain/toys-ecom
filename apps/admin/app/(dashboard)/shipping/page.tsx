'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Printer, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Switch } from '@repo/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { getQueryErrorMessage } from '@/lib/api-client';
import { courierApi, type ProviderStatus } from '@/lib/api/courier';
import { useAdminPermissions } from '@/lib/permissions';

const inr = (n: number | string | null | undefined) =>
  n === null || n === undefined ? '—' : `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const input = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/** Admin → Shipping: shipments, providers, analytics and cost reconciliation across all couriers. */
export default function ShippingHubPage() {
  const { can } = useAdminPermissions();
  const canEdit = can('shipping:write');
  return (
    <div className="space-y-6">
      <PageHeader title="Shipping" description="Every courier in one place: shipments, provider setup, costs and reconciliation." />
      <Tabs defaultValue="shipments">
        <TabsList className="flex-wrap">
          <TabsTrigger value="shipments">Shipments</TabsTrigger>
          <TabsTrigger value="providers">Providers</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger>
        </TabsList>
        <TabsContent value="shipments"><ShipmentsTab /></TabsContent>
        <TabsContent value="providers"><ProvidersTab canEdit={canEdit} /></TabsContent>
        <TabsContent value="analytics"><AnalyticsTab /></TabsContent>
        <TabsContent value="reconciliation"><ReconciliationTab canEdit={canEdit} /></TabsContent>
      </Tabs>
    </div>
  );
}

// ─── Shipments ────────────────────────────────────────────────────────────────
function ShipmentsTab() {
  const qc = useQueryClient();
  const [provider, setProvider] = useState('');
  const [status, setStatus] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['courier', 'shipments', provider, status], queryFn: () => courierApi.shipments({ provider: provider || undefined, status: status || undefined, limit: 50 }) });
  const uncertain = useQuery({ queryKey: ['courier', 'uncertain'], queryFn: courierApi.uncertain });
  const syncAll = useMutation({ mutationFn: courierApi.syncAll, onSuccess: () => void qc.invalidateQueries({ queryKey: ['courier', 'shipments'] }) });

  const bulk = useMutation({
    mutationFn: () => courierApi.bulkLabels([...sel]),
    onSuccess: ({ blob, skipped }) => {
      setNote(skipped.length ? `${skipped.length} skipped: ${skipped.map((s) => s.reason).join(' ')}` : null);
      window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    },
    onError: (e) => setNote(getQueryErrorMessage(e)),
  });

  const rows = list.data ?? [];
  const toggle = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-4 pt-4">
      {uncertain.data?.length ? (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-950 dark:border-red-800 dark:bg-red-950 dark:text-red-50">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{uncertain.data.length} booking(s) with an unknown outcome</p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {uncertain.data.map((s) => (
                <li key={s.id}><Link className="underline" href={`/orders/${s.orderId}`}>Order {s.orderId.slice(0, 8)}</Link> — check the courier portal, then resolve it on the order.</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <select className={`${input} w-40`} value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="Filter by provider">
          <option value="">All couriers</option>
          <option value="amazon_shipping">Amazon Shipping</option>
          <option value="shiprocket">Shiprocket</option>
        </select>
        <select className={`${input} w-44`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">Any status</option>
          {['BOOKED', 'LABEL_GENERATED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'NDR', 'RTO_INITIATED', 'CANCELLED', 'BOOKING_UNCERTAIN'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </select>
        <Button variant="outline" size="sm" onClick={() => syncAll.mutate()} disabled={syncAll.isPending}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${syncAll.isPending ? 'animate-spin' : ''}`} aria-hidden /> Update tracking
        </Button>
        <Button size="sm" onClick={() => bulk.mutate()} disabled={!sel.size || bulk.isPending}>
          <Printer className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Print {sel.size || ''} label{sel.size === 1 ? '' : 's'}
        </Button>
      </div>
      {note ? <p role="status" className="text-xs text-amber-800 dark:text-amber-300">{note}</p> : null}
      {syncAll.data ? <p className="text-xs text-muted-foreground">Checked {syncAll.data.polled}, updated {syncAll.data.updated}, failed {syncAll.data.failed}{syncAll.data.skipped ? ` (${syncAll.data.skipped})` : ''}.</p> : null}

      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : list.isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-muted" aria-busy="true" />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No shipments booked through the multi-courier panel yet. Open an order and use “Compare shipping rates”.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr><th className="w-8 p-2" /><th className="p-2">Order</th><th className="p-2">Courier</th><th className="p-2">Tracking</th><th className="p-2">Status</th><th className="p-2 text-right">Cost</th><th className="p-2">Booked</th></tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2"><input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Select shipment ${s.trackingId ?? s.id}`} /></td>
                  <td className="p-2"><Link className="text-primary hover:underline" href={`/orders/${s.orderId}`}>{s.orderId.slice(0, 8)}</Link></td>
                  <td className="p-2">{s.carrierName ?? s.provider}<span className="block text-xs text-muted-foreground">{s.serviceName}</span></td>
                  <td className="p-2 font-mono text-xs">{s.trackingId ?? '—'}</td>
                  <td className="p-2"><Badge variant="neutral">{s.status.replace(/_/g, ' ').toLowerCase()}</Badge></td>
                  <td className="p-2 text-right tabular-nums" title="Invoiced if known, else confirmed, else quoted">{inr(s.invoicedTotal ?? s.confirmedTotal ?? s.quotedTotal)}</td>
                  <td className="p-2 text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Providers ────────────────────────────────────────────────────────────────
function ProvidersTab({ canEdit }: { canEdit: boolean }) {
  const q = useQuery({ queryKey: ['courier', 'providers'], queryFn: courierApi.providers });
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <div className="mt-4 h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
  return (
    <div className="space-y-4 pt-4">
      {q.data!.map((p) => <ProviderCard key={p.provider} p={p} canEdit={canEdit} onChanged={() => void q.refetch()} />)}
      <TemplatesCard canEdit={canEdit} />
    </div>
  );
}

function ProviderCard({ p, canEdit, onChanged }: { p: ProviderStatus; canEdit: boolean; onChanged: () => void }) {
  const [probe, setProbe] = useState({ pincode: '', city: '', state: '' });
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [policy, setPolicy] = useState({ d: String(p.weightPolicy.volumetricDivisor), s: String(p.weightPolicy.slabKg * 1000) });
  const [err, setErr] = useState<string | null>(null);
  const test = useMutation({
    mutationFn: () => courierApi.testProvider(p.provider, probe.pincode ? probe : undefined),
    onSuccess: (r) => { setResult(r); onChanged(); },
    onError: (e) => setResult({ ok: false, message: getQueryErrorMessage(e) }),
  });
  const toggle = useMutation({ mutationFn: (v: boolean) => courierApi.setEnabled(p.provider, v), onSuccess: () => { setErr(null); onChanged(); }, onError: (e) => setErr(getQueryErrorMessage(e)) });
  const savePolicy = useMutation({
    mutationFn: () => courierApi.setPolicy(p.provider, { volumetricDivisor: Number(policy.d), weightSlabGrams: Number(policy.s), weightRounding: 'CEIL_TO_SLAB' }),
    onSuccess: () => { setErr(null); onChanged(); },
    onError: (e) => setErr(getQueryErrorMessage(e)),
  });
  const needsProbe = p.requiresVerification;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{p.displayName}</CardTitle>
          {p.environment ? <Badge variant={p.environment === 'production' ? 'success' : 'warning'}>{p.environment}</Badge> : null}
          <Badge variant={p.verified ? 'success' : 'neutral'}>{p.verified ? 'Verified' : 'Not verified'}</Badge>
          <Badge variant={p.enabled ? 'success' : 'neutral'}>{p.enabled ? 'On' : 'Off'}</Badge>
        </div>
        {canEdit ? (
          <label className="flex items-center gap-2 text-sm">
            <span>Use for quotes &amp; booking</span>
            <Switch checked={p.enabled} disabled={toggle.isPending} onCheckedChange={(v) => toggle.mutate(v)} aria-label={`Enable ${p.displayName}`} />
          </label>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-1 text-sm">
          <Li ok={p.configured} text={p.configured ? 'Credentials present on the API service (never shown here).' : 'Credentials missing on the API service.'} />
          <Li ok={p.verified} text={p.verified ? 'A real API call has succeeded.' : 'No successful API call yet — not live.'} />
        </ul>
        {p.blockers.length ? (
          <ul className="list-disc space-y-1 rounded-md bg-amber-50 p-3 pl-7 text-xs text-amber-950 dark:bg-amber-950 dark:text-amber-50">
            {p.blockers.map((b) => <li key={b}>{b}</li>)}
          </ul>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Supports: {p.capabilities.cod ? 'COD, ' : ''}{p.capabilities.prepaid ? 'prepaid, ' : ''}{p.capabilities.cancel ? 'cancellation, ' : 'no cancel API, '}
          {p.capabilities.trackingPush ? 'webhook tracking' : 'polled tracking'}; {p.capabilities.maxPackagesPerShipment} package per shipment
          {p.capabilities.quoteTtlMinutes ? `; quotes expire in ${p.capabilities.quoteTtlMinutes} min` : ''}.
        </p>

        {canEdit ? (
          <>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              {needsProbe ? (
                <>
                  <input className={input} placeholder="Probe PIN code" inputMode="numeric" maxLength={6} value={probe.pincode} onChange={(e) => setProbe({ ...probe, pincode: e.target.value })} aria-label="Probe PIN code" />
                  <input className={input} placeholder="City" value={probe.city} onChange={(e) => setProbe({ ...probe, city: e.target.value })} aria-label="Probe city" />
                  <input className={input} placeholder="State" value={probe.state} onChange={(e) => setProbe({ ...probe, state: e.target.value })} aria-label="Probe state" />
                </>
              ) : <span className="sm:col-span-3" />}
              <Button variant="outline" onClick={() => { setResult(null); test.mutate(); }} disabled={test.isPending || (needsProbe && Boolean(probe.pincode) && (!/^\d{6}$/.test(probe.pincode) || !probe.city || !probe.state))}>
                {test.isPending ? 'Testing…' : 'Test connection'}
              </Button>
            </div>
            {needsProbe ? <p className="text-xs text-muted-foreground">A probe PIN fetches a real (non-binding) rate from your warehouse. Without one only the login is checked, which does not prove the Shipping API is enabled.</p> : null}
            {result ? <p role="status" className={`text-sm ${result.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{result.message}</p> : null}

            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Weight rules (volumetric divisor)</summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <label className="space-y-1 text-xs">Volumetric divisor<input className={input} inputMode="numeric" value={policy.d} onChange={(e) => setPolicy({ ...policy, d: e.target.value })} /></label>
                <label className="space-y-1 text-xs">Weight slab (grams)<input className={input} inputMode="numeric" value={policy.s} onChange={(e) => setPolicy({ ...policy, s: e.target.value })} /></label>
                <Button className="self-end" variant="outline" onClick={() => savePolicy.mutate()} disabled={savePolicy.isPending}>Save</Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Currently ÷{p.weightPolicy.volumetricDivisor}, {p.weightPolicy.slabKg} kg slabs — {p.weightPolicy.verified ? p.weightPolicy.source : 'an assumption. Enter the figure from your rate card.'}</p>
            </details>
          </>
        ) : null}
        {err ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{err}</p> : null}
      </CardContent>
    </Card>
  );
}

const Li = ({ ok, text }: { ok: boolean; text: string }) => (
  <li className="flex items-start gap-2">
    {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />}
    {text}
  </li>
);

function TemplatesCard({ canEdit }: { canEdit: boolean }) {
  const q = useQuery({ queryKey: ['courier', 'templates', 'all'], queryFn: courierApi.templates });
  const [f, setF] = useState({ name: '', l: '', w: '', h: '', tare: '' });
  const [err, setErr] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => courierApi.createTemplate({ name: f.name, lengthCm: Number(f.l), widthCm: Number(f.w), heightCm: Number(f.h), tareGrams: f.tare ? Number(f.tare) : 0 }),
    onSuccess: () => { setF({ name: '', l: '', w: '', h: '', tare: '' }); setErr(null); void q.refetch(); },
    onError: (e) => setErr(getQueryErrorMessage(e)),
  });
  const off = useMutation({ mutationFn: (id: string) => courierApi.setTemplateActive(id, false), onSuccess: () => void q.refetch() });
  return (
    <Card>
      <CardHeader><CardTitle>Box presets</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y text-sm">
          {(q.data ?? []).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>{t.name} — {Number(t.lengthCm)}×{Number(t.widthCm)}×{Number(t.heightCm)} cm{t.tareGrams ? `, box ${t.tareGrams} g` : ''}</span>
              {canEdit ? <button className="text-xs text-red-700 hover:underline dark:text-red-300" onClick={() => off.mutate(t.id)}>Remove</button> : null}
            </li>
          ))}
          {q.data?.length === 0 ? <li className="py-2 text-muted-foreground">No presets yet.</li> : null}
        </ul>
        {canEdit ? (
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
            <input className={input} placeholder="Name e.g. Small box" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Preset name" />
            <input className={input} placeholder="L cm" inputMode="decimal" value={f.l} onChange={(e) => setF({ ...f, l: e.target.value })} aria-label="Length cm" />
            <input className={input} placeholder="W cm" inputMode="decimal" value={f.w} onChange={(e) => setF({ ...f, w: e.target.value })} aria-label="Width cm" />
            <input className={input} placeholder="H cm" inputMode="decimal" value={f.h} onChange={(e) => setF({ ...f, h: e.target.value })} aria-label="Height cm" />
            <input className={input} placeholder="Box g" inputMode="numeric" value={f.tare} onChange={(e) => setF({ ...f, tare: e.target.value })} aria-label="Empty box weight in grams" />
            <Button onClick={() => create.mutate()} disabled={!f.name || !f.l || !f.w || !f.h || create.isPending}>Add</Button>
          </div>
        ) : null}
        {err ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{err}</p> : null}
      </CardContent>
    </Card>
  );
}

// ─── Analytics ────────────────────────────────────────────────────────────────
function AnalyticsTab() {
  const q = useQuery({ queryKey: ['courier', 'analytics'], queryFn: () => courierApi.analytics() });
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.isLoading || !q.data) return <div className="mt-4 h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
  const a = q.data;
  const stat = (k: string, v: string, hint?: string) => (
    <div key={k} className="rounded-xl border p-3" title={hint}><p className="text-xs text-muted-foreground">{k}</p><p className="text-xl font-bold tabular-nums">{v}</p></div>
  );
  const table = (title: string, rows: typeof a.byProvider) => (
    <Card><CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader><CardContent>
      {rows.length ? <table className="w-full text-sm"><tbody>{rows.map((r) => <tr key={r.key} className="border-t first:border-0"><td className="py-1">{r.key}</td><td className="py-1 text-right tabular-nums">{r.count}</td><td className="py-1 text-right tabular-nums">{inr(r.averageCost)}</td></tr>)}</tbody></table> : <p className="text-sm text-muted-foreground">No data yet.</p>}
    </CardContent></Card>
  );
  return (
    <div className="space-y-4 pt-4">
      <p className="text-xs text-muted-foreground">Last 30 days. Averages use the best known cost per shipment: {a.costBasis.invoiced} invoiced, {a.costBasis.confirmedAtBooking} confirmed at booking, {a.costBasis.quotedOnly} quote only.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('Shipments', String(a.totalShipments))}
        {stat('Average cost', inr(a.averageCost))}
        {stat('RTO', a.rtoPercent === null ? '—' : `${a.rtoPercent}%`)}
        {stat('Delivered of closed', a.deliverySuccessPercent === null ? '—' : `${a.deliverySuccessPercent}%`)}
        {stat('Avg delivery time', a.averageDeliveryDays === null ? '—' : `${a.averageDeliveryDays.toFixed(1)} days`)}
        {stat('Estimated savings', inr(a.estimatedSavings.total), 'Quote vs the cheapest comparable alternative. NOT money actually saved.')}
      </div>
      <p className="text-xs text-muted-foreground">Estimated savings compare quotes for the same parcel on the same day ({a.estimatedSavings.shipmentsCompared} shipments). They are estimates, not realised savings — real savings are only known from courier invoices (see Reconciliation).</p>
      <div className="grid gap-3 md:grid-cols-2">
        {table('By provider (count · avg cost)', a.byProvider)}
        {table('By courier', a.byCourier)}
        {table('COD vs prepaid', a.byPaymentMode)}
        {table('By weight slab', a.byWeightSlab)}
        {table('By destination state', a.byDestinationState)}
      </div>
    </div>
  );
}

// ─── Reconciliation ───────────────────────────────────────────────────────────
function ReconciliationTab({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['courier', 'reconciliation'], queryFn: courierApi.reconciliation });
  const [edit, setEdit] = useState<{ id: string; total: string; grams: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => courierApi.recordInvoice(edit!.id, { invoicedTotal: Number(edit!.total), billedWeightGrams: edit!.grams ? Number(edit!.grams) : undefined }),
    onSuccess: () => { setEdit(null); setErr(null); void qc.invalidateQueries({ queryKey: ['courier'] }); },
    onError: (e) => setErr(getQueryErrorMessage(e)),
  });
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <div className="mt-4 h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
  const rows = q.data ?? [];
  return (
    <div className="space-y-3 pt-4">
      <p className="text-xs text-muted-foreground">Enter what the courier actually billed (from its invoice) to compare against what we expected. Nothing here is guessed.</p>
      {rows.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing to reconcile yet — delivered shipments appear here.</p> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.shipment.id} className="rounded-xl border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><Link className="text-primary hover:underline" href={`/orders/${r.shipment.orderId}`}>{r.shipment.trackingId ?? r.shipment.id.slice(0, 8)}</Link> · {r.shipment.carrierName ?? r.shipment.provider}</span>
                <span className="tabular-nums text-xs">Expected {inr(r.expected)} · Invoiced {inr(r.invoiced)}{r.difference !== null ? ` · Δ ${inr(r.difference)}` : ''}</span>
              </div>
              {r.flags.map((f) => <p key={f.kind + f.detail} className="mt-1 text-xs text-amber-800 dark:text-amber-300">{f.detail}</p>)}
              {canEdit ? (edit?.id === r.shipment.id ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <input className={`${input} w-36`} placeholder="Invoiced ₹" inputMode="decimal" value={edit.total} onChange={(e) => setEdit({ ...edit, total: e.target.value })} aria-label="Invoiced amount" />
                  <input className={`${input} w-40`} placeholder="Billed grams (opt.)" inputMode="numeric" value={edit.grams} onChange={(e) => setEdit({ ...edit, grams: e.target.value })} aria-label="Billed weight in grams" />
                  <Button size="sm" onClick={() => save.mutate()} disabled={!edit.total || save.isPending}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
                </div>
              ) : <button className="mt-1 text-xs text-primary hover:underline" onClick={() => setEdit({ id: r.shipment.id, total: '', grams: '' })}>{r.invoiced === null ? 'Record courier invoice' : 'Update invoice'}</button>) : null}
            </li>
          ))}
        </ul>
      )}
      {err ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{err}</p> : null}
    </div>
  );
}
