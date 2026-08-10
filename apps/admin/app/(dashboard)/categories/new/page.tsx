'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import type { AdminCategoryListItem } from '@repo/types';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import {
  CategoryForm,
  type CategoryFormValues,
} from '@/components/categories/category-form';
import { categoriesApi, mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

export default function NewCategoryPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: parents } = useQuery({
    queryKey: queryKeys.categories.list({ limit: 200 }),
    queryFn: async () => {
      const res = await categoriesApi.list({ limit: 200 });
      return (res.data ?? []) as AdminCategoryListItem[];
    },
  });

  const parentOptions = useMemo(
    () => (parents ?? []).map((c) => ({ id: c.id, name: c.name })),
    [parents],
  );

  const mutation = useMutation({
    mutationFn: async ({
      values,
      imageAssetId,
    }: {
      values: CategoryFormValues;
      imageAssetId: string | null;
    }) => {
      const payload = {
        name: values.name,
        slug: values.slug || undefined,
        description: values.description || null,
        imageUrl: values.imageUrl || null,
        sortOrder: Number(values.sortOrder) || 0,
        isActive: values.isActive,
        isFeatured: values.isFeatured,
        parentId: values.parentId || null,
        metaTitle: values.metaTitle || null,
        metaDescription: values.metaDescription || null,
      };
      const created = await categoriesApi.create(payload);
      const id = (created.data as { id?: string } | undefined)?.id;
      if (id && imageAssetId) {
        await mediaApi.registerUsage(imageAssetId, {
          entityType: 'category',
          entityId: id,
          field: 'imageUrl',
        });
      }
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      toast.success('Category created successfully');
      if (id) router.push(`/categories/${id}/edit`);
      else router.push('/categories');
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Could not create category.';
      setErrorMessage(message);
      toast.error(`Failed to create category — ${message}`);
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/categories">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader
        title="New category"
        description="Create a taxonomy category for the storefront and navigation"
      />
      <div className="max-w-2xl">
        <CategoryForm
          parentOptions={parentOptions}
          submitLabel="Create category"
          pending={mutation.isPending}
          errorMessage={errorMessage}
          onSubmit={async (values, imageAssetId) => {
            setErrorMessage(null);
            await mutation.mutateAsync({ values, imageAssetId });
          }}
        />
      </div>
    </>
  );
}
