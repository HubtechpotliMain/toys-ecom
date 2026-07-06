'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { brandsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  productCount: number;
}

const columns: ColumnDef<BrandRow>[] = [
  { accessorKey: 'name', header: 'Brand' },
  { accessorKey: 'slug', header: 'Slug' },
  { accessorKey: 'productCount', header: 'Products' },
];

export default function BrandsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.brands.list({ q: search }),
    queryFn: async () => {
      const res = await brandsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as BrandRow[];
    },
  });

  return (
    <>
      <PageHeader title="Brands" description="Manage product brands" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search brands..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
