'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface AuditRow {
  id: string;
  entityType: string;
  entityId: string;
  fromStatus: string | null;
  toStatus: string;
  notes: string | null;
  createdAt: string;
}

const columns: ColumnDef<AuditRow>[] = [
  { accessorKey: 'entityType', header: 'Entity' },
  {
    accessorKey: 'entityId',
    header: 'ID',
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.entityId.slice(0, 8)}…</span>,
  },
  {
    accessorKey: 'fromStatus',
    header: 'From',
    cell: ({ row }) => row.original.fromStatus ?? '—',
  },
  {
    accessorKey: 'toStatus',
    header: 'To',
    cell: ({ row }) => <Badge variant="outline">{row.original.toStatus}</Badge>,
  },
  { accessorKey: 'notes', header: 'Notes', cell: ({ row }) => row.original.notes ?? '—' },
  {
    accessorKey: 'createdAt',
    header: 'When',
    cell: ({ row }) => formatDate(row.original.createdAt),
  },
];

export default function CmsAuditPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.audit({ limit: 100 }),
    queryFn: async () => {
      const res = await cmsExperienceApi.audit({ limit: 100 });
      return (res.data ?? []) as AuditRow[];
    },
  });

  return (
    <>
      <PageHeader title="CMS Audit" description="Publishing workflow history and content governance" />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
