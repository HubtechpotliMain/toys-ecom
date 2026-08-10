'use client';

import { use, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, CheckCircle2, ImageIcon, Loader2, Pencil, Upload, X } from 'lucide-react';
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
import { categoriesApi, mediaApi, ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

interface SubcategoryForm {
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

type UploadStatus = 'idle' | 'uploading' | 'done' | 'error';

interface SubcategoryImageUploadProps {
  subcategoryId: string;
  currentImageUrl?: string | null;
  onUploaded: (url: string) => void;
}

function SubcategoryImageUpload({ subcategoryId, currentImageUrl, onUploaded }: SubcategoryImageUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [preview, setPreview] = useState<string | null>(currentImageUrl ?? null);

  async function handleFile(file: File) {
    setStatus('uploading');
    try {
      const res = await mediaApi.upload(file);
      const asset = ((res as { data?: { id?: string; url?: string; publicUrl?: string } }).data ?? res) as {
        id?: string; url?: string; publicUrl?: string;
      };
      const url = asset.publicUrl ?? asset.url;
      if (!url) throw new Error('No URL returned');
      setPreview(url);
      onUploaded(url);
      if (asset.id) {
        await mediaApi.registerUsage(asset.id, { entityType: 'subcategory', entityId: subcategoryId, field: 'imageUrl' }).catch(() => {});
      }
      setStatus('done');
      setTimeout(() => setStatus((s) => (s === 'done' ? 'idle' : s)), 3000);
    } catch (err) {
      setStatus('error');
      toast.error(err instanceof ApiError ? err.message : 'Image upload failed');
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
        {preview ? (
          <Image src={preview} alt="" fill className="object-contain p-1" unoptimized />
        ) : (
          <div className="flex h-full items-center justify-center">
            <ImageIcon className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        {status === 'uploading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={status === 'uploading'}
          onClick={() => fileRef.current?.click()}
          className="h-7 px-2 text-xs"
        >
          <Upload className="mr-1 h-3 w-3" />
          {preview ? 'Replace' : 'Upload'}
        </Button>
        {status === 'done' && <CheckCircle2 className="h-4 w-4 text-green-600" />}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          disabled={status === 'uploading'}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ''; }}
        />
      </div>
    </div>
  );
}

function NewSubcategoryImageUpload({
  imageUrl,
  onUploaded,
}: {
  imageUrl: string;
  onUploaded: (url: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<UploadStatus>('idle');

  async function handleFile(file: File) {
    setStatus('uploading');
    try {
      const res = await mediaApi.upload(file);
      const asset = ((res as { data?: { url?: string; publicUrl?: string } }).data ?? res) as {
        url?: string; publicUrl?: string;
      };
      const url = asset.publicUrl ?? asset.url;
      if (!url) throw new Error('No URL returned');
      onUploaded(url);
      setStatus('done');
      setTimeout(() => setStatus((s) => (s === 'done' ? 'idle' : s)), 3000);
    } catch {
      setStatus('error');
      toast.error('Image upload failed');
    }
  }

  return (
    <div className="flex items-center gap-3">
      {imageUrl ? (
        <div className="relative h-10 w-10 overflow-hidden rounded border bg-muted">
          <Image src={imageUrl} alt="" fill className="object-contain p-0.5" unoptimized />
        </div>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={status === 'uploading'}
        onClick={() => fileRef.current?.click()}
        className="h-7 px-2 text-xs"
      >
        {status === 'uploading' ? (
          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
        ) : (
          <Upload className="mr-1 h-3 w-3" />
        )}
        {imageUrl ? 'Replace' : 'Upload image'}
      </Button>
      {status === 'done' && <CheckCircle2 className="h-4 w-4 text-green-600" />}
      {imageUrl ? (
        <button type="button" className="text-xs text-muted-foreground hover:text-destructive" onClick={() => onUploaded('')}>
          Remove
        </button>
      ) : null}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" disabled={status === 'uploading'}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ''; }} />
    </div>
  );
}

interface SubEntry {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  imageUrl?: string | null;
}

function EditSubcategoryInline({
  sub,
  onSave,
  onCancel,
  isPending,
  editImageUrl,
  onImageUploaded,
}: {
  sub: SubEntry;
  onSave: (data: Partial<SubcategoryForm & { imageUrl?: string }>) => void;
  onCancel: () => void;
  isPending: boolean;
  editImageUrl: string;
  onImageUploaded: (url: string) => void;
}) {
  const [name, setName] = useState(sub.name);
  const [slug, setSlug] = useState(sub.slug);
  const [sortOrder, setSortOrder] = useState(sub.sortOrder);
  const [isActive, setIsActive] = useState(sub.isActive);

  return (
    <div className="space-y-2 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Edit subcategory</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-medium">Name</label>
          <input
            className="w-full rounded border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Slug</label>
          <input
            className="w-full rounded border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Sort order</label>
          <input
            type="number"
            className="w-full rounded border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
        </div>
        <div className="flex items-end pb-1.5">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 rounded border" />
            Active
          </label>
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-medium">Image</p>
        <SubcategoryImageUpload subcategoryId={sub.id} currentImageUrl={editImageUrl || sub.imageUrl} onUploaded={onImageUploaded} />
      </div>
      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          className="h-7 px-3 text-xs"
          disabled={isPending}
          onClick={() => onSave({ name, slug, sortOrder, isActive, imageUrl: editImageUrl || undefined })}
        >
          {isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
          Save
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-3 text-xs" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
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
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [newSubImageUrl, setNewSubImageUrl] = useState<string>('');
  const [editSubImageUrl, setEditSubImageUrl] = useState<string>('');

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
      toast.success('Category saved successfully');
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Could not save category.';
      setErrorMessage(msg);
      toast.error(`Failed to save category — ${msg}`);
    },
  });

  const createSubMutation = useMutation({
    mutationFn: ({ data, imageUrl }: { data: SubcategoryForm; imageUrl?: string }) =>
      categoriesApi.createSubcategory(id, {
        name: data.name,
        slug: data.slug || undefined,
        sortOrder: Number(data.sortOrder) || 0,
        isActive: data.isActive,
        imageUrl: imageUrl || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
      subForm.reset({ name: '', slug: '', sortOrder: 0, isActive: true });
      setSubError(null);
      setNewSubImageUrl('');
      toast.success('Subcategory added');
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Could not add subcategory.';
      setSubError(msg);
      toast.error(msg);
    },
  });

  const updateSubMutation = useMutation({
    mutationFn: ({ subId, data }: { subId: string; data: Partial<SubcategoryForm & { imageUrl?: string }> }) =>
      categoriesApi.updateSubcategory(subId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
      setEditingSubId(null);
      toast.success('Subcategory updated');
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Could not update subcategory.');
    },
  });

  const deleteSubMutation = useMutation({
    mutationFn: (subId: string) => categoriesApi.deleteSubcategory(subId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) });
      toast.success('Subcategory deleted');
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
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Subcategories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="max-h-96 space-y-2 overflow-y-auto rounded-md border p-2">
              {(category.subcategories ?? []).map((sub) => (
                <li key={sub.id} className="rounded-md border bg-card text-sm">
                  {editingSubId === sub.id ? (
                    <EditSubcategoryInline
                      sub={sub}
                      onSave={(data) => updateSubMutation.mutate({ subId: sub.id, data })}
                      onCancel={() => setEditingSubId(null)}
                      isPending={updateSubMutation.isPending}
                      editImageUrl={editSubImageUrl}
                      onImageUploaded={(url) => setEditSubImageUrl(url)}
                    />
                  ) : (
                    <div className="flex items-center gap-2 px-3 py-2">
                      {(sub as { imageUrl?: string | null }).imageUrl ? (
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded border bg-muted">
                          <Image
                            src={(sub as { imageUrl?: string | null }).imageUrl!}
                            alt=""
                            fill
                            className="object-contain p-0.5"
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border bg-muted">
                          <ImageIcon className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{sub.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {sub.slug} · {sub.isActive ? 'Active' : 'Inactive'}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2"
                          onClick={() => {
                            setEditingSubId(sub.id);
                            setEditSubImageUrl((sub as { imageUrl?: string | null }).imageUrl ?? '');
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-destructive hover:text-destructive"
                          disabled={deleteSubMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete subcategory "${sub.name}"?\n\nThis cannot be undone.`)) {
                              deleteSubMutation.mutate(sub.id);
                            }
                          }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
              {(category.subcategories ?? []).length === 0 ? (
                <li className="py-8 text-center text-sm text-muted-foreground">
                  No subcategories yet. Add one below.
                </li>
              ) : null}
            </ul>

            <form
              onSubmit={subForm.handleSubmit((data) =>
                createSubMutation.mutate({ data, imageUrl: newSubImageUrl || undefined }),
              )}
              className="space-y-3 rounded-md border p-3"
            >
              <p className="text-sm font-medium text-foreground">Add subcategory</p>
              <FormInput control={subForm.control} name="name" label="Name" required />
              <FormInput control={subForm.control} name="slug" label="Slug" placeholder="auto from name" />
              <FormInput control={subForm.control} name="sortOrder" label="Sort order" type="number" />
              <FormCheckbox control={subForm.control} name="isActive" label="Active" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Image (optional)</p>
                <NewSubcategoryImageUpload
                  imageUrl={newSubImageUrl}
                  onUploaded={setNewSubImageUrl}
                />
              </div>
              {subError ? <p className="text-sm text-destructive">{subError}</p> : null}
              <Button type="submit" size="sm" disabled={createSubMutation.isPending}>
                {createSubMutation.isPending ? (
                  <><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />Adding…</>
                ) : (
                  'Add subcategory'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
