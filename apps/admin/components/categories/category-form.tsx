'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, ImageIcon, Loader2, Sparkles, Upload } from 'lucide-react';
import { CategoryImageGuide } from './category-image-guide';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { MediaPicker, type MediaPickerSelection } from '@/components/cms/media-picker';
import { ApiError, mediaApi } from '@/lib/api';
import { generateCategoryPageSeo } from '@/lib/ai-page-seo';
import { BreadcrumbPreview } from './breadcrumb-preview';

export const categoryFormSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  slug: z.string().max(255).optional(),
  description: z.string().max(5000).optional(),
  imageUrl: z.string().max(2000).optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  parentId: z.string().optional(),
  metaTitle: z.string().max(255).optional(),
  metaDescription: z.string().max(500).optional(),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export const DEFAULT_CATEGORY_FORM: CategoryFormValues = {
  name: '',
  slug: '',
  description: '',
  imageUrl: '',
  sortOrder: 0,
  isActive: true,
  isFeatured: false,
  parentId: '',
  metaTitle: '',
  metaDescription: '',
};

interface ParentOption {
  id: string;
  name: string;
}

interface CategoryFormProps {
  defaultValues?: Partial<CategoryFormValues>;
  parentOptions: ParentOption[];
  excludeParentId?: string;
  submitLabel: string;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: CategoryFormValues, imageAssetId: string | null) => void | Promise<void>;
  formId?: string;
  onFormReady?: (form: UseFormReturn<CategoryFormValues>) => void;
  categoryId?: string;
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

type UploadStatus = 'idle' | 'uploading' | 'done' | 'error';

export function CategoryForm({
  defaultValues,
  parentOptions,
  excludeParentId,
  submitLabel,
  pending,
  errorMessage,
  onSubmit,
  formId = 'category-form',
  onFormReady,
  categoryId,
}: CategoryFormProps) {
  const [imageAssetId, setImageAssetId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [seoGenerating, setSeoGenerating] = useState(false);
  const [seoMessage, setSeoMessage] = useState<string | null>(null);
  const [seoError, setSeoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const slugTouched = useRef(false);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { ...DEFAULT_CATEGORY_FORM, ...defaultValues },
  });

  const { control, handleSubmit, setValue, watch, reset, formState } = form;
  const name = watch('name');
  const slug = watch('slug');
  const description = watch('description');
  const parentId = watch('parentId');
  const imageUrl = watch('imageUrl');

  useEffect(() => {
    onFormReady?.(form);
  }, [form, onFormReady]);

  useEffect(() => {
    if (defaultValues) {
      reset({ ...DEFAULT_CATEGORY_FORM, ...defaultValues });
      slugTouched.current = Boolean(defaultValues.slug);
      setUploadStatus('idle');
      setUploadError(null);
      setSeoMessage(null);
      setSeoError(null);
    }
  }, [defaultValues, reset]);

  useEffect(() => {
    if (formState.dirtyFields.slug) {
      slugTouched.current = true;
    }
  }, [formState.dirtyFields.slug]);

  useEffect(() => {
    if (!slugTouched.current && name) {
      setValue('slug', slugify(name), { shouldDirty: false });
    }
  }, [name, setValue]);

  const parentName =
    parentOptions.find((p) => p.id === parentId)?.name ?? null;

  const parentSelectOptions = parentOptions
    .filter((p) => p.id !== excludeParentId)
    .map((p) => ({ value: p.id, label: p.name }));

  function applyImage(url: string, assetId: string | null) {
    setValue('imageUrl', url, { shouldDirty: true, shouldTouch: true });
    setImageAssetId(assetId);
  }

  async function uploadLocalFile(file: File) {
    setUploadStatus('uploading');
    setUploadError(null);
    try {
      const res = await mediaApi.upload(file);
      const asset = ((res as { data?: { id?: string; url?: string; publicUrl?: string } }).data ??
        res) as { id?: string; url?: string; publicUrl?: string };
      const url = asset.publicUrl ?? asset.url;
      if (!url) throw new Error('Upload succeeded but no URL was returned');
      applyImage(url, asset.id ?? null);
      if (categoryId && asset.id) {
        try {
          await mediaApi.registerUsage(asset.id, {
            entityType: 'category',
            entityId: categoryId,
            field: 'imageUrl',
          });
        } catch {
          // best-effort
        }
      }
      setUploadStatus('done');
      window.setTimeout(() => setUploadStatus((s) => (s === 'done' ? 'idle' : s)), 3500);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Upload failed. Try again.';
      setUploadError(message);
      setUploadStatus('error');
    }
  }

  function onPickerSelect(asset: MediaPickerSelection) {
    applyImage(asset.url, asset.id);
    setUploadStatus('done');
    setUploadError(null);
    window.setTimeout(() => setUploadStatus((s) => (s === 'done' ? 'idle' : s)), 3500);
  }

  const busy = uploadStatus === 'uploading';

  async function generateSeo() {
    if (!name.trim()) {
      setSeoMessage(null);
      setSeoError('Enter a category name before generating SEO.');
      return;
    }

    setSeoGenerating(true);
    setSeoMessage(null);
    setSeoError(null);
    try {
      const result = await generateCategoryPageSeo({
        name,
        slug: slug ?? '',
        description,
      });
      setValue('metaTitle', result.metaTitle, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      setValue('metaDescription', result.metaDescription, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      setSeoMessage('SEO generated. Review the fields, then save the category.');
    } catch (error) {
      setSeoError(error instanceof Error ? error.message : 'Could not generate SEO.');
    } finally {
      setSeoGenerating(false);
    }
  }

  return (
    <form
      id={formId}
      onSubmit={handleSubmit((values) => onSubmit(values, imageAssetId))}
      className="space-y-6"
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">General</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="name" label="Name" required />
          <FormInput
            control={control}
            name="slug"
            label="Slug"
            placeholder="auto from name"
          />
          <FormTextarea control={control} name="description" label="Description" />
          <FormSelect
            control={control}
            name="parentId"
            label="Parent category"
            placeholder="None (top level)"
            options={parentSelectOptions}
          />
          <FormInput control={control} name="sortOrder" label="Sort order" type="number" />
          <div className="flex flex-wrap gap-6">
            <FormCheckbox control={control} name="isActive" label="Active" />
            <FormCheckbox control={control} name="isFeatured" label="Featured" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Category image</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="relative aspect-[4/3] w-full max-w-[16rem] shrink-0 overflow-hidden rounded-xl border bg-[#fcfbf8]">
              {imageUrl ? (
                <Image
                  src={imageUrl}
                  alt=""
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-muted-foreground">
                  <ImageIcon className="h-10 w-10" />
                  <span className="text-xs">No category image yet</span>
                </div>
              )}
              {busy ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80 backdrop-blur-[1px]">
                  <Loader2 className="h-8 w-8 animate-spin text-joy-600" />
                  <span className="text-xs font-medium">Uploading image…</span>
                </div>
              ) : null}
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <p className="text-sm text-muted-foreground">
                Upload from your computer or choose from the media library. The preview shows
                exactly how the tile is cropped on the storefront.
              </p>
              <CategoryImageGuide imageUrl={imageUrl} />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  {busy ? 'Uploading…' : 'Upload from computer'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setPickerOpen(true)}
                >
                  Browse media library
                </Button>
                {imageUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      applyImage('', null);
                      setUploadStatus('idle');
                      setUploadError(null);
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp,image/jpeg,image/gif,image/*"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadLocalFile(file);
                  e.target.value = '';
                }}
              />

              {uploadStatus === 'done' ? (
                <p className="flex items-center gap-2 text-sm text-success" role="status">
                  <CheckCircle2 className="h-4 w-4" />
                  Upload complete — click Save category to publish.
                </p>
              ) : null}
              {uploadStatus === 'error' && uploadError ? (
                <p className="text-sm text-destructive" role="alert">
                  {uploadError}
                </p>
              ) : null}
            </div>
          </div>

          <FormInput
            control={control}
            name="imageUrl"
            label="Image URL (optional paste)"
            placeholder="https://…"
          />
        </CardContent>
      </Card>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Choose category image"
        usage={
          categoryId
            ? { entityType: 'category', entityId: categoryId, field: 'imageUrl' }
            : undefined
        }
        onSelect={onPickerSelect}
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-lg">SEO</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={seoGenerating || !name.trim()}
            onClick={() => void generateSeo()}
          >
            {seoGenerating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            {seoGenerating ? 'Generating…' : 'Generate with AI'}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="metaTitle" label="Meta title" />
          <FormTextarea control={control} name="metaDescription" label="Meta description" />
          {seoMessage ? (
            <p className="flex items-center gap-2 text-sm text-success" role="status">
              <CheckCircle2 className="h-4 w-4" />
              {seoMessage}
            </p>
          ) : null}
          {seoError ? (
            <p className="text-sm text-destructive" role="alert">
              {seoError}
            </p>
          ) : null}
          <BreadcrumbPreview parentName={parentName} name={name} />
        </CardContent>
      </Card>

      {errorMessage ? (
        <p className="text-sm text-destructive">{errorMessage}</p>
      ) : null}

      <Button type="submit" disabled={pending || busy || seoGenerating}>
        {pending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
