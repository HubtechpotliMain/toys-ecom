'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { toast } from 'sonner';
import { auditLogsApi } from '@/lib/api';
import { saveBlob } from '@/lib/api/transfer';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface AuditLogRow {
  id: string;
  action: string;
  module: string | null;
  entityType: string;
  entityId: string;
  adminName: string;
  ipAddress: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  createdAt: string;
}

const columns: ColumnDef<AuditLogRow>[] = [
  { accessorKey: 'action', header: 'Action' },
  { accessorKey: 'module', header: 'Module' },
  { accessorKey: 'entityType', header: 'Entity' },
  { accessorKey: 'adminName', header: 'Admin' },
  {
    accessorKey: 'createdAt',
    header: 'Timestamp',
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
];

export default function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const blob = await auditLogsApi.exportCsv({ q: search || undefined, module: module || undefined });
      saveBlob(blob, `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      toast.error(getQueryErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.auditLogs.list({ q: search, module }),
    queryFn: async () => {
      const res = await auditLogsApi.list({ q: search || undefined, module: module || undefined, limit: 50 });
      return (res.data ?? []) as AuditLogRow[];
    },
  });

  const grouped = (data ?? []).reduce<Record<string, AuditLogRow[]>>((acc, row) => {
    const day = row.createdAt.slice(0, 10);
    acc[day] = acc[day] ?? [];
    acc[day]!.push(row);
    return acc;
  }, {});

  return (
    <>
      <PageHeader title="Audit Logs" description="Enterprise audit trail with filters and export" />
      <div className="mb-6 flex flex-wrap gap-3">
        <div className="min-w-[240px] flex-1">
          <SearchInput value={search} onChange={setSearch} placeholder="Search logs..." />
        </div>
        <Input className="max-w-[180px]" placeholder="Module filter" value={module} onChange={(e) => setModule(e.target.value)} />
        <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
          {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : isLoading ? (
        <DataTable columns={columns} data={[]} loading />
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([day, rows]) => (
            <div key={day}>
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{day}</h3>
              <div className="space-y-2">
                {rows.map((row) => (
                  <div key={row.id} className="rounded-lg border border-white/10 bg-white/5 p-3 backdrop-blur-md">
                    <button type="button" className="flex w-full items-center justify-between text-left text-sm" onClick={() => setExpanded(expanded === row.id ? null : row.id)}>
                      <span><strong>{row.action}</strong> · {row.entityType} · {row.adminName}</span>
                      <span className="text-muted-foreground">{formatDateTime(row.createdAt)}</span>
                    </button>
                    {expanded === row.id && (
                      <div className="mt-2 grid gap-2 text-xs md:grid-cols-2">
                        <pre className="overflow-auto rounded bg-muted p-2">{JSON.stringify(row.oldValues, null, 2)}</pre>
                        <pre className="overflow-auto rounded bg-muted p-2">{JSON.stringify(row.newValues, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
