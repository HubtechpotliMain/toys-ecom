'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { AdminActionsMenu } from '@/components/admins/admin-actions-menu';
import { PermissionMatrixPanel } from '@/components/admins/permission-matrix-panel';
import { InviteAdminDialog } from '@/components/admins/invite-admin-dialog';
import { StepUpDialog, useStepUp } from '@/components/settings/step-up-dialog';
import { listAdmins, type AdminRow } from '@/lib/api/admins';
import { getCurrentAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/utils';

const STATUS_STYLES: Record<AdminRow['status'], string> = {
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  invited: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  suspended: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-300',
  disabled: 'bg-muted text-muted-foreground',
};

const STATUS_LABELS: Record<AdminRow['status'], string> = {
  active: 'Active',
  invited: 'Invitation pending',
  suspended: 'Suspended',
  disabled: 'Disabled',
};

export default function AdminsPage() {
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const stepUp = useStepUp();

  const { data: me } = useQuery({ queryKey: ['admin-me'], queryFn: getCurrentAdmin });

  // The API enforces `rbac:read` on the matrix regardless; this only avoids
  // rendering a panel that would 403, and keeps the authorization model out of
  // sight of administrators who cannot already see role configuration.
  const canSeeMatrix = (me?.permissions ?? []).includes('rbac:read') || me?.role === 'super_admin';
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admins'],
    queryFn: listAdmins,
  });

  const columns = useMemo<ColumnDef<AdminRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">
              {row.original.firstName} {row.original.lastName}
              {row.original.id === me?.id ? (
                <span className="ml-2 text-xs text-muted-foreground">(you)</span>
              ) : null}
            </p>
            <p className="truncate text-sm text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      { accessorKey: 'roleName', header: 'Role' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[row.original.status]}`}
          >
            {STATUS_LABELS[row.original.status]}
          </span>
        ),
      },
      {
        id: 'twoFactor',
        header: '2FA',
        cell: ({ row }) =>
          row.original.twoFactorStatus === 'enabled' ? (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              Enabled
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-sm text-amber-700 dark:text-amber-400"
              title="Will be required to enrol at next sign-in"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden />
              Pending
            </span>
          ),
      },
      {
        id: 'sessions',
        header: 'Devices',
        cell: ({ row }) => (
          <span className="text-sm tabular-nums">{row.original.activeSessions}</span>
        ),
      },
      {
        accessorKey: 'lastLoginAt',
        header: 'Last sign-in',
        cell: ({ row }) =>
          row.original.lastLoginAt ? formatDate(row.original.lastLoginAt) : 'Never',
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <AdminActionsMenu
              admin={row.original}
              isSelf={row.original.id === me?.id}
              onStepUpRequired={stepUp.require}
              onMessage={setNotice}
            />
          </div>
        ),
      },
    ],
    [me?.id, stepUp.require],
  );

  const filtered = useMemo(() => {
    const rows = data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.email.toLowerCase().includes(q) ||
        row.firstName.toLowerCase().includes(q) ||
        row.lastName.toLowerCase().includes(q) ||
        row.roleName.toLowerCase().includes(q),
    );
  }, [data, search]);

  const pendingInvites = (data ?? []).filter((a) => a.status === 'invited').length;

  return (
    <>
      <PageHeader
        title="Administrators"
        description="Invite staff, manage roles, and recover accounts"
        actions={<InviteAdminDialog onStepUpRequired={stepUp.require} />}
      />

      {notice ? (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline-offset-4 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="min-w-[240px] flex-1">
          <SearchInput value={search} onChange={setSearch} placeholder="Search administrators..." />
        </div>
        {pendingInvites > 0 ? (
          <p className="text-sm text-muted-foreground">
            {pendingInvites} invitation{pendingInvites === 1 ? '' : 's'} awaiting acceptance
          </p>
        ) : null}
      </div>

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={filtered} loading={isLoading} />
      )}

      {canSeeMatrix ? (
        <div className="mt-10 border-t pt-8">
          <PermissionMatrixPanel />
        </div>
      ) : null}

      <StepUpDialog
        open={stepUp.open}
        action={stepUp.action}
        onOpenChange={stepUp.setOpen}
        onVerified={stepUp.onVerified}
      />
    </>
  );
}
