'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { productsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';
import type { ProductListItem } from '@repo/types';

const columns: ColumnDef<ProductListItem>[] = [
  {
    accessorKey: 'name',
    header: 'Product',
    cell: ({ row }) => (
      <Link
        href={`/products/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  { accessorKey: 'brandName', header: 'Brand' },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    cell: ({ row }) => formatCurrency(row.original.basePrice),
  },
  {
    accessorKey: 'isFeatured',
    header: 'Featured',
    cell: ({ row }) =>
      row.original.isFeatured ? (
        <Badge>Featured</Badge>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

export default function ProductsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.products.list({ q: search }),
    queryFn: async () => {
      const res = await productsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as ProductListItem[];
    },
  });

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage your product catalog"
        actions={
          <Button asChild>
            <Link href="/products/new">
              <Plus className="mr-2 h-4 w-4" />
              Add Product
            </Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search products..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
