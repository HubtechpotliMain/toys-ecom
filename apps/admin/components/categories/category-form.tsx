'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { MediaPickerField } from '@/components/cms/media-picker';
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
  /** Expose form instance for parent pages that need watchers */
  onFormReady?: (form: UseFormReturn<CategoryFormValues>) => void;
  /** When editing, register DAM usage against this category id */
  categoryId?: string;
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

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
  const slugTouched = useRef(false);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { ...DEFAULT_CATEGORY_FORM, ...defaultValues },
  });

  const { control, handleSubmit, setValue, watch, reset, formState } = form;
  const name = watch('name');
  const parentId = watch('parentId');
  const imageUrl = watch('imageUrl');

  useEffect(() => {
    onFormReady?.(form);
  }, [form, onFormReady]);

  useEffect(() => {
    if (defaultValues) {
      reset({ ...DEFAULT_CATEGORY_FORM, ...defaultValues });
      slugTouched.current = Boolean(defaultValues.slug);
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
          <CardTitle className="text-lg">Media</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <MediaPickerField
            label="Category image"
            value={imageUrl || undefined}
            usage={
              categoryId
                ? { entityType: 'category', entityId: categoryId, field: 'imageUrl' }
                : undefined
            }
            onChange={(url, asset) => {
              setValue('imageUrl', url, { shouldDirty: true, shouldTouch: true });
              setImageAssetId(asset?.id ?? null);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Upload from your computer or choose from the media library. Recommended:{' '}
            <strong>1000×1000</strong> transparent PNG/WebP, subject filling ~70–80% of the canvas.
          </p>
          <FormInput
            control={control}
            name="imageUrl"
            label="Image URL (optional paste)"
            placeholder="https://…"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">SEO</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="metaTitle" label="Meta title" />
          <FormTextarea control={control} name="metaDescription" label="Meta description" />
          <BreadcrumbPreview parentName={parentName} name={name} />
        </CardContent>
      </Card>

      {errorMessage ? (
        <p className="text-sm text-destructive">{errorMessage}</p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
