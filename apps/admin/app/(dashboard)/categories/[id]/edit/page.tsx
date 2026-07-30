'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import type { AdminCategoryDetail, AdminCategoryListItem } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { FormCheckbox, FormInput } from '@/components/forms';
import {
  CategoryForm,
  type CategoryFormValues,
} from '@/components/categories/category-form';
import { categoriesApi, mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

interface SubcategoryForm {
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

export default function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [subError, setSubError] = useState<string | null>(null);

  const {
    data: category,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.categories.detail(id),
    queryFn: async () => {
      const res = await categoriesApi.get(id);
      return res.data as AdminCategoryDetail;
    },
  });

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

  const formDefaults = useMemo<Partial<CategoryFormValues> | undefined>(() => {
    if (!category) return undefined;
    return {
      name: category.name,
      slug: category.slug,
      description: category.description ?? '',
      imageUrl: category.imageUrl ?? '',
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      isFeatured: category.isFeatured,
      parentId: category.parentId ?? '',
      metaTitle: category.metaTitle ?? '',
      metaDescription: category.metaDescription ?? '',
    };
  }, [category]);

  const subForm = useForm<SubcategoryForm>({
    defaultValues: { name: '', slug: '', sortOrder: 0, isActive: true },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      values,
      imageAssetId,
    }: {
      values: CategoryFormValues;
      imageAssetId: string | null;
    }) => {
      await categoriesApi.update(id, {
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
      });
      if (imageAssetId) {
        await mediaApi.registerUsage(imageAssetId, {
          entityType: 'category',
          entityId: id,
          field: 'imageUrl',
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save category.');
    },
  });

  const createSubMutation = useMutation({
    mutationFn: (data: SubcategoryForm) =>
      categoriesApi.createSubcategory(id, {
        name: data.name,
        slug: data.slug || undefined,
        sortOrder: Number(data.sortOrder) || 0,
        isActive: data.isActive,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
      subForm.reset({ name: '', slug: '', sortOrder: 0, isActive: true });
      setSubError(null);
    },
    onError: (err: unknown) => {
      setSubError(err instanceof Error ? err.message : 'Could not add subcategory.');
    },
  });

  const deleteSubMutation = useMutation({
    mutationFn: (subId: string) => categoriesApi.deleteSubcategory(subId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
    },
  });

  if (isError) {
    return (
      <>
        <Button variant="ghost" asChild className="mb-4">
          <Link href="/categories">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Link>
        </Button>
        <PageHeader title="Edit category" />
        <ErrorState
          message={error instanceof Error ? error.message : 'Something went wrong.'}
          onRetry={() => refetch()}
        />
      </>
    );
  }

  if (isLoading || !category) {
    return (
      <>
        <PageHeader title="Edit category" />
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      </>
    );
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/categories">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader
        title={`Edit: ${category.name}`}
        description={`${category.productCount} published products · /categories/${category.slug}`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <CategoryForm
            categoryId={id}
            defaultValues={formDefaults}
            parentOptions={parentOptions}
            excludeParentId={id}
            submitLabel="Save category"
            pending={updateMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={async (values, imageAssetId) => {
              setErrorMessage(null);
              await updateMutation.mutateAsync({ values, imageAssetId });
            }}
          />
          {updateMutation.isSuccess ? (
            <p className="mt-3 text-sm text-success">Saved successfully.</p>
          ) : null}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Subcategories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="max-h-80 space-y-2 overflow-y-auto rounded-md border p-3">
              {(category.subcategories ?? []).map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">{sub.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {sub.slug} · {sub.isActive ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    disabled={deleteSubMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete subcategory "${sub.name}"?`)) {
                        deleteSubMutation.mutate(sub.id);
                      }
                    }}
                  >
                    Delete
                  </Button>
                </li>
              ))}
              {(category.subcategories ?? []).length === 0 ? (
                <li className="py-6 text-center text-sm text-muted-foreground">
                  No subcategories yet.
                </li>
              ) : null}
            </ul>

            <form
              onSubmit={subForm.handleSubmit((data) => createSubMutation.mutate(data))}
              className="space-y-3 rounded-md border p-3"
            >
              <p className="text-sm font-medium">Add subcategory</p>
              <FormInput control={subForm.control} name="name" label="Name" required />
              <FormInput control={subForm.control} name="slug" label="Slug" />
              <FormInput
                control={subForm.control}
                name="sortOrder"
                label="Sort order"
                type="number"
              />
              <FormCheckbox control={subForm.control} name="isActive" label="Active" />
              {subError ? <p className="text-sm text-destructive">{subError}</p> : null}
              <Button type="submit" disabled={createSubMutation.isPending}>
                {createSubMutation.isPending ? 'Adding…' : 'Add subcategory'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
