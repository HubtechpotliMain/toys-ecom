'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { getQueryErrorMessage } from '@/lib/api-client';
import { formatDate } from '@/lib/utils';

type ApiResult = Promise<{ data?: unknown }>;

/**
 * One coupon UI for both admin routes.
 *
 * `/coupons` and `/marketing/coupons` used to be two different pages over two
 * different controllers — one of them expecting columns (`discountType`,
 * `discountValue`) the table never had, and neither able to create a coupon.
 * Both routes now render this component; the only thing that differs is the
 * API prefix they call (and therefore the permission the API checks:
 * `pricing:*` on /admin/coupons, `marketing:*` on /admin/marketing/coupons).
 * Server-side both prefixes validate with the same DTOs and write the same
 * `coupons` table.
 */

export interface CouponRow {
  id: string;
  code: string;
  name: string | null;
  description: string | null;
  type: string;
  category: string;
  value: string;
  minOrderAmount: string | null;
  maxDiscount: string | null;
  usageCount: number;
  usageLimit: number | null;
  perUserLimit: number | null;
  isActive: boolean;
  isStackable: boolean;
  startsAt: string | null;
  expiresAt: string | null;
}

export interface CouponsApi {
  list: (params: { q?: string; limit?: number }) => ApiResult;
  create: (data: unknown) => ApiResult;
  update: (id: string, data: unknown) => ApiResult;
  delete: (id: string) => ApiResult;
}

const TYPES = [
  { value: 'percentage', label: 'Percentage off' },
  { value: 'fixed', label: 'Fixed amount off' },
  { value: 'free_shipping', label: 'Free shipping' },
];

// Mirrors COUPON_CATEGORIES in apps/api/src/modules/marketing/marketing.constants.ts
const CATEGORIES = ['standard', 'first_order', 'birthday', 'festival', 'referral', 'employee', 'vip'];

interface FormState {
  code: string;
  name: string;
  description: string;
  type: string;
  category: string;
  value: string;
  minOrderAmount: string;
  maxDiscount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

const EMPTY: FormState = {
  code: '',
  name: '',
  description: '',
  type: 'percentage',
  category: 'standard',
  value: '',
  minOrderAmount: '',
  maxDiscount: '',
  usageLimit: '',
  perUserLimit: '1',
  startsAt: '',
  expiresAt: '',
  isActive: true,
};

/** ISO instant → value for <input type="datetime-local"> in the admin's local time. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local (local time) → ISO instant, so the API stores an unambiguous UTC timestamp. */
function fromLocalInput(v: string): string | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function toForm(c: CouponRow): FormState {
  return {
    code: c.code,
    name: c.name ?? '',
    description: c.description ?? '',
    type: c.type,
    category: c.category ?? 'standard',
    value: c.value ?? '',
    minOrderAmount: c.minOrderAmount ?? '',
    maxDiscount: c.maxDiscount ?? '',
    usageLimit: c.usageLimit == null ? '' : String(c.usageLimit),
    perUserLimit: c.perUserLimit == null ? '' : String(c.perUserLimit),
    startsAt: toLocalInput(c.startsAt),
    expiresAt: toLocalInput(c.expiresAt),
    isActive: c.isActive,
  };
}

function validate(f: FormState): string | null {
  if (!/^[A-Za-z0-9_-]{3,50}$/.test(f.code.trim())) return 'Code must be 3-50 letters, digits, "-" or "_".';
  const value = Number(f.value);
  if (f.type !== 'free_shipping') {
    if (!f.value.trim() || !Number.isFinite(value) || value < 0) return 'Discount value must be a non-negative number.';
    if (f.type === 'percentage' && value > 100) return 'Percentage cannot exceed 100.';
  }
  for (const [label, v] of [
    ['Minimum order', f.minOrderAmount],
    ['Maximum discount', f.maxDiscount],
  ] as const) {
    if (v.trim() && (!Number.isFinite(Number(v)) || Number(v) < 0)) return `${label} must be a non-negative number.`;
  }
  for (const [label, v] of [
    ['Usage limit', f.usageLimit],
    ['Per-user limit', f.perUserLimit],
  ] as const) {
    if (v.trim() && (!Number.isInteger(Number(v)) || Number(v) < 1)) return `${label} must be a whole number of at least 1.`;
  }
  const s = fromLocalInput(f.startsAt);
  const e = fromLocalInput(f.expiresAt);
  if (s && e && new Date(e).getTime() <= new Date(s).getTime()) return 'Expiry must be after the start date.';
  return null;
}

function toPayload(f: FormState) {
  const num = (v: string) => (v.trim() ? Number(v) : undefined);
  const int = (v: string) => (v.trim() ? Math.trunc(Number(v)) : undefined);
  return {
    code: f.code.trim().toUpperCase(),
    name: f.name.trim() || undefined,
    description: f.description.trim() || undefined,
    type: f.type,
    category: f.category,
    value: f.type === 'free_shipping' ? 0 : Number(f.value),
    minOrderAmount: num(f.minOrderAmount),
    maxDiscount: num(f.maxDiscount),
    usageLimit: int(f.usageLimit),
    perUserLimit: int(f.perUserLimit),
    startsAt: fromLocalInput(f.startsAt),
    expiresAt: fromLocalInput(f.expiresAt),
    isActive: f.isActive,
  };
}

function formatValue(c: CouponRow) {
  if (c.type === 'percentage') return `${Number(c.value)}%${c.maxDiscount ? ` (max ₹${Number(c.maxDiscount)})` : ''}`;
  if (c.type === 'fixed') return `₹${Number(c.value)}`;
  if (c.type === 'free_shipping') return 'Free shipping';
  return c.value;
}

export function CouponsManager({
  api,
  queryKey,
  canWrite,
  title = 'Coupons',
  description = 'Discount codes customers can apply at checkout. The server validates every rule and calculates the discount.',
}: {
  api: CouponsApi;
  /** Query-key root to invalidate; both routes share the coupons table, so pass both roots if needed. */
  queryKey: readonly unknown[];
  canWrite: boolean;
  title?: string;
  description?: string;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; row: CouponRow } | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch, error } = useQuery({
    queryKey: [...queryKey, 'list', { q: search }],
    queryFn: async () => {
      const res = await api.list({ q: search || undefined, limit: 100 });
      return (res.data ?? []) as CouponRow[];
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  const invalidate = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['coupons'] }),
    qc.invalidateQueries({ queryKey: ['marketing', 'coupons'] }),
  ]);

  const openCreate = () => {
    setForm(EMPTY);
    setFormError(null);
    setDialog({ mode: 'create' });
  };
  const openEdit = (row: CouponRow) => {
    setForm(toForm(row));
    setFormError(null);
    setDialog({ mode: 'edit', row });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!dialog) return;
      const problem = validate(form);
      if (problem) throw new Error(problem);
      const payload = toPayload(form);
      if (dialog.mode === 'create') await api.create(payload);
      else await api.update(dialog.row.id, payload);
    },
    onSuccess: async () => {
      toast.success(dialog?.mode === 'create' ? 'Coupon created' : 'Coupon updated');
      setDialog(null);
      await invalidate();
    },
    onError: (e) => setFormError(getQueryErrorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.update(id, { isActive: !isActive }),
    onSuccess: async (_r, { isActive }) => {
      toast.success(isActive ? 'Coupon deactivated' : 'Coupon activated');
      await invalidate();
    },
    onError: (e) => toast.error(getQueryErrorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(id),
    onSuccess: async () => {
      toast.success('Coupon archived');
      await invalidate();
    },
    onError: (e) => toast.error(getQueryErrorMessage(e)),
  });

  const columns: ColumnDef<CouponRow>[] = [
    { accessorKey: 'code', header: 'Code', cell: ({ row }) => <span className="font-mono font-medium">{row.original.code}</span> },
    { accessorKey: 'type', header: 'Type', cell: ({ row }) => <Badge variant="outline">{row.original.type}</Badge> },
    { id: 'value', header: 'Value', cell: ({ row }) => formatValue(row.original) },
    {
      id: 'minOrder',
      header: 'Min order',
      cell: ({ row }) => (row.original.minOrderAmount ? `₹${Number(row.original.minOrderAmount)}` : '—'),
    },
    {
      accessorKey: 'usageCount',
      header: 'Used',
      cell: ({ row }) => `${row.original.usageCount}${row.original.usageLimit ? ` / ${row.original.usageLimit}` : ''}`,
    },
    {
      id: 'window',
      header: 'Valid',
      cell: ({ row }) => {
        const s = row.original.startsAt ? formatDate(row.original.startsAt) : null;
        const e = row.original.expiresAt ? formatDate(row.original.expiresAt) : null;
        if (!s && !e) return 'Always';
        return `${s ?? '…'} → ${e ?? '…'}`;
      },
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />,
    },
    ...(canWrite
      ? ([
          {
            id: 'actions',
            header: '',
            cell: ({ row }) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: row.original.id, isActive: row.original.isActive })}
                >
                  {row.original.isActive ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-600"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`Archive coupon ${row.original.code}? Customers will no longer be able to use it.`)) {
                      remove.mutate(row.original.id);
                    }
                  }}
                >
                  Archive
                </Button>
              </div>
            ),
          },
        ] as ColumnDef<CouponRow>[])
      : []),
  ];

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={canWrite ? <Button onClick={openCreate}>Create coupon</Button> : undefined}
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search coupons..." />
      </div>
      {isError ? (
        <ErrorState error={error} message={getQueryErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}

      <Dialog open={dialog !== null} onOpenChange={(open) => (!open ? setDialog(null) : undefined)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === 'edit' ? `Edit ${dialog.row.code}` : 'Create coupon'}</DialogTitle>
            <DialogDescription>
              Dates are entered in your local time and stored as absolute instants. Usage is counted only after payment is confirmed.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required>
              <Input
                value={form.code}
                maxLength={50}
                placeholder="WELCOME10"
                disabled={dialog?.mode === 'edit' && (dialog.row.usageCount ?? 0) > 0}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Name">
              <Input value={form.name} maxLength={150} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Type" required>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={form.type === 'percentage' ? 'Percentage (0–100)' : form.type === 'fixed' ? 'Amount (₹)' : 'Value'} required={form.type !== 'free_shipping'}>
              <Input
                type="number"
                min="0"
                max={form.type === 'percentage' ? 100 : undefined}
                step="0.01"
                value={form.type === 'free_shipping' ? '0' : form.value}
                disabled={form.type === 'free_shipping'}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
              />
            </Field>
            <Field label="Minimum order (₹)">
              <Input type="number" min="0" step="0.01" value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} />
            </Field>
            <Field label="Maximum discount (₹)">
              <Input type="number" min="0" step="0.01" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} />
            </Field>
            <Field label="Total usage limit">
              <Input type="number" min="1" step="1" placeholder="Unlimited" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} />
            </Field>
            <Field label="Per-customer limit">
              <Input type="number" min="1" step="1" placeholder="Unlimited" value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} />
            </Field>
            <Field label="Starts at">
              <Input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
            </Field>
            <Field label="Expires at">
              <Input type="datetime-local" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
            </Field>
            <Field label="Category">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'first_order' ? 'first_order (only a customer’s first order)' : c}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 pt-6 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Active
            </label>
            <div className="sm:col-span-2">
              <Field label="Description (shown to customers)">
                <Input value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
            </div>
          </div>
          {formError ? (
            <p className="text-sm text-red-600" data-testid="coupon-form-error">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {dialog?.mode === 'edit' ? 'Save changes' : 'Create coupon'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="font-medium">
        {label}
        {required ? <span className="text-red-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}
