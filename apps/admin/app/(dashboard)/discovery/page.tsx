'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { Button } from '@repo/ui/button';
import { discoveryApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface DimensionRow {
  id: string;
  type: string;
  slug: string;
  name: string;
  isActive: boolean;
}

const columns: ColumnDef<DimensionRow>[] = [
  { accessorKey: 'type', header: 'Type' },
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'slug', header: 'Slug' },
  {
    id: 'actions',
    header: '',
    cell: ({ row }) => (
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/discovery/${row.original.id}`}>Edit CMS</Link>
      </Button>
    ),
  },
];

export default function DiscoveryAdminPage() {
  const [type, setType] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.discovery.list({ type }),
    queryFn: async () => {
      const res = await discoveryApi.list(type ? { type } : undefined);
      return (res.data ?? []) as DimensionRow[];
    },
  });

  return (
    <>
      <PageHeader title="Discovery dimensions" description="CMS for Explore landing pages" />
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'age', 'interest', 'occasion', 'budget', 'trending'].map((t) => (
          <Button
            key={t || 'all'}
            variant={type === t ? 'default' : 'outline'}
            size="sm"
            onClick={() => setType(t)}
          >
            {t || 'All'}
          </Button>
        ))}
      </div>
      <DataTable columns={columns} data={data ?? []} loading={isLoading} />
    </>
  );
}
