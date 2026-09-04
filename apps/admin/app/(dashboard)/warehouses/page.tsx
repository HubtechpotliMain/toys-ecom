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
import { ErrorState } from '@/components/error-state';
import { warehouseApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { useAdminPermissions } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';

interface WarehouseRow {
  id: string;
  name: string;
  code: string;
  warehouseType: string;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  isActive: boolean;
  isDefault: boolean;
  priority: number;
}

const WAREHOUSE_TYPES = ['fulfillment', 'returns', 'dark_store', 'dropship', 'store'];

interface FormState {
  code: string;
  name: string;
  warehouseType: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  priority: string;
  isDefault: boolean;
}

const EMPTY_FORM: FormState = {
  code: '',
  name: '',
  warehouseType: 'fulfillment',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  priority: '0',
  isDefault: false,
};

function toForm(row: WarehouseRow): FormState {
  return {
    code: row.code,
    name: row.name,
    warehouseType: row.warehouseType,
    city: row.city ?? '',
    state: row.state ?? '',
    pincode: row.pincode ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    priority: String(row.priority ?? 0),
    isDefault: row.isDefault,
  };
}

function toPayload(f: FormState, mode: 'create' | 'edit') {
  const body: Record<string, unknown> = {
    code: f.code.trim().toUpperCase(),
    name: f.name.trim(),
    warehouseType: f.warehouseType,
    city: f.city.trim() || undefined,
    state: f.state.trim() || undefined,
    pincode: f.pincode.trim() || undefined,
    phone: f.phone.trim() || undefined,
    email: f.email.trim() || undefined,
    priority: Number.isFinite(Number(f.priority)) ? Math.max(0, Math.trunc(Number(f.priority))) : 0,
  };
  // The flag is only ever *set*, never cleared, from the form — removing the
  // default happens by promoting another warehouse (API rule).
  if (f.isDefault) body.isDefault = true;
  if (mode === 'create') body.isActive = true;
  return body;
}

/**
 * Warehouses.
 *
 * Exactly one warehouse is the default (the one inventory writes, order
 * allocation and returns fall back to). The rules the buttons follow are the
 * API's rules: the default must be active, an inactive warehouse cannot be
 * promoted, and the default cannot be deactivated until another has taken
 * over. Buttons are hidden without `warehouse:write`; the API enforces the
 * permission independently.
 */
export default function WarehousesPage() {
  const qc = useQueryClient();
  const { can } = useAdminPermissions();
  const canWrite = can('warehouse:write');
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; row: WarehouseRow } | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.warehouses.list({ includeInactive: true }),
    queryFn: async () => {
      const res = await warehouseApi.list({ includeInactive: true });
      return (res.data ?? []) as WarehouseRow[];
    },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.warehouses.all });

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setDialog({ mode: 'create' });
  };
  const openEdit = (row: WarehouseRow) => {
    setForm(toForm(row));
    setFormError(null);
    setDialog({ mode: 'edit', row });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!dialog) return;
      if (!form.name.trim()) throw new Error('Name is required.');
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$/.test(form.code.trim())) {
        throw new Error('Code must be 2-20 characters: letters, digits, "-" or "_".');
      }
      if (dialog.mode === 'create') await warehouseApi.create(toPayload(form, 'create'));
      else await warehouseApi.update(dialog.row.id, toPayload(form, 'edit'));
    },
    onSuccess: async () => {
      toast.success(dialog?.mode === 'create' ? 'Warehouse created' : 'Warehouse updated');
      setDialog(null);
      await invalidate();
    },
    onError: (e) => setFormError(getQueryErrorMessage(e)),
  });

  const setDefault = useMutation({
    mutationFn: (id: string) => warehouseApi.setDefault(id),
    onSuccess: async (_r, id) => {
      const row = data?.find((w) => w.id === id);
      toast.success(`${row?.code ?? 'Warehouse'} is now the default warehouse`);
      await invalidate();
    },
    onError: (e) => toast.error(getQueryErrorMessage(e)),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      active ? warehouseApi.activate(id) : warehouseApi.deactivate(id),
    onSuccess: async (_r, { active }) => {
      toast.success(active ? 'Warehouse activated' : 'Warehouse deactivated');
      await invalidate();
    },
    onError: (e) => toast.error(getQueryErrorMessage(e)),
  });

  const columns: ColumnDef<WarehouseRow>[] = [
    { accessorKey: 'code', header: 'Code' },
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'warehouseType', header: 'Type' },
    {
      id: 'location',
      header: 'Location',
      cell: ({ row }) => [row.original.city, row.original.state].filter(Boolean).join(', ') || '—',
    },
    { accessorKey: 'priority', header: 'Priority' },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.isActive && row.original.status === 'active' ? 'secondary' : 'outline'}>
          {row.original.isActive && row.original.status === 'active' ? 'active' : 'inactive'}
        </Badge>
      ),
    },
    {
      accessorKey: 'isDefault',
      header: 'Default',
      cell: ({ row }) => (row.original.isDefault ? <Badge data-testid="warehouse-default-badge">Default</Badge> : null),
    },
    ...(canWrite
      ? ([
          {
            id: 'actions',
            header: '',
            cell: ({ row }) => {
              const w = row.original;
              const active = w.isActive && w.status === 'active';
              const busy = setDefault.isPending || toggleActive.isPending;
              return (
                <div className="flex flex-wrap justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(w)}>
                    Edit
                  </Button>
                  {!w.isDefault ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !active}
                      title={active ? 'Make this the default warehouse' : 'Activate the warehouse before making it default'}
                      onClick={() => setDefault.mutate(w.id)}
                    >
                      Set as default
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || (w.isDefault && active)}
                    title={w.isDefault && active ? 'Set another warehouse as default first' : undefined}
                    onClick={() => toggleActive.mutate({ id: w.id, active: !active })}
                  >
                    {active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              );
            },
          },
        ] as ColumnDef<WarehouseRow>[])
      : []),
  ];

  const defaultWarehouse = data?.find((w) => w.isDefault);

  return (
    <>
      <PageHeader
        title="Warehouses"
        description="Manage fulfillment centers and storage locations. Inventory, order allocation and returns fall back to the default warehouse."
        meta={
          defaultWarehouse ? (
            <Badge variant="secondary">Default: {defaultWarehouse.code}</Badge>
          ) : (
            <Badge variant="destructive">No default warehouse set</Badge>
          )
        }
        actions={canWrite ? <Button onClick={openCreate}>New warehouse</Button> : undefined}
      />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}

      <Dialog open={dialog !== null} onOpenChange={(open) => (!open ? setDialog(null) : undefined)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === 'edit' ? `Edit ${dialog.row.code}` : 'New warehouse'}</DialogTitle>
            <DialogDescription>
              Code is the short identifier used on picklists and shipping labels.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required>
              <Input
                value={form.code}
                maxLength={20}
                placeholder="WH-DEL"
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Name" required>
              <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Type">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.warehouseType}
                onChange={(e) => setForm({ ...form, warehouseType: e.target.value })}
              >
                {WAREHOUSE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority (lower = preferred)">
              <Input type="number" min="0" max="1000" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
            </Field>
            <Field label="City">
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="State">
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </Field>
            <Field label="Pincode">
              <Input value={form.pincode} maxLength={20} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} maxLength={30} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 pt-6 text-sm">
              <input
                type="checkbox"
                checked={form.isDefault}
                disabled={dialog?.mode === 'edit' && dialog.row.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              />
              Make this the default warehouse
            </label>
          </div>
          {formError ? (
            <p className="text-sm text-red-600" data-testid="warehouse-form-error">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {dialog?.mode === 'edit' ? 'Save changes' : 'Create warehouse'}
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
