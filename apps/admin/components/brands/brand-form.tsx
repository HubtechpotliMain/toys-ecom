'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FileUpload } from '@repo/ui/file-upload';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FormCheckbox, FormInput, FormTextarea } from '@/components/forms';
import { mediaApi } from '@/lib/api';

export const brandFormSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  slug: z.string().max(255).optional(),
  description: z.string().max(5000).optional(),
  logoUrl: z.string().max(2000).optional(),
  logoDarkUrl: z.string().max(2000).optional(),
  logoLightUrl: z.string().max(2000).optional(),
  bannerUrl: z.string().max(2000).optional(),
  brandColor: z.string().max(32).optional(),
  categoryBadge: z.string().max(40).optional(),
  isOfficialPartner: z.boolean(),
  showOnHomepage: z.boolean(),
  websiteUrl: z
    .string()
    .max(2000)
    .optional()
    .refine((v) => !v || v === '' || /^https?:\/\/.+/i.test(v), {
      message: 'Website must be a valid URL (https://...)',
    }),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  isActive: z.boolean(),
  metaTitle: z.string().max(255).optional(),
  metaDescription: z.string().max(500).optional(),
});

export type BrandFormValues = z.infer<typeof brandFormSchema>;

export const DEFAULT_BRAND_FORM: BrandFormValues = {
  name: '',
  slug: '',
  description: '',
  logoUrl: '',
  logoDarkUrl: '',
  logoLightUrl: '',
  bannerUrl: '',
  brandColor: '',
  categoryBadge: '',
  isOfficialPartner: false,
  showOnHomepage: false,
  websiteUrl: '',
  sortOrder: 0,
  isActive: true,
  metaTitle: '',
  metaDescription: '',
};

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function uploadImage(
  files: File[],
  setValue: (name: keyof BrandFormValues, value: string) => void,
  field: keyof BrandFormValues,
) {
  const file = files[0];
  if (!file) return;
  const res = await mediaApi.upload(file);
  const asset = (res.data ?? res) as { publicUrl?: string; url?: string };
  const url = asset.publicUrl ?? asset.url;
  if (!url) throw new Error('Upload succeeded but no URL returned');
  setValue(field, url);
}

interface BrandFormProps {
  defaultValues?: Partial<BrandFormValues>;
  submitLabel: string;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: BrandFormValues, logoAssetId: string | null) => void | Promise<void>;
}

export function BrandForm({
  defaultValues,
  submitLabel,
  pending,
  errorMessage,
  onSubmit,
}: BrandFormProps) {
  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const slugTouched = useRef(false);

  const form = useForm<BrandFormValues>({
    resolver: zodResolver(brandFormSchema),
    defaultValues: { ...DEFAULT_BRAND_FORM, ...defaultValues },
  });

  const { control, handleSubmit, setValue, watch, reset, formState } = form;
  const name = watch('name');
  const logoUrl = watch('logoUrl');

  useEffect(() => {
    if (defaultValues) {
      reset({ ...DEFAULT_BRAND_FORM, ...defaultValues });
      slugTouched.current = Boolean(defaultValues.slug);
    }
  }, [defaultValues, reset]);

  useEffect(() => {
    if (formState.dirtyFields.slug) slugTouched.current = true;
  }, [formState.dirtyFields.slug]);

  useEffect(() => {
    if (!slugTouched.current && name) {
      setValue('slug', slugify(name), { shouldDirty: false });
    }
  }, [name, setValue]);

  return (
    <form
      id="brand-form"
      onSubmit={handleSubmit((values) => onSubmit(values, logoAssetId))}
      className="space-y-6"
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">General</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="name" label="Name" required />
          <FormInput control={control} name="slug" label="Slug" placeholder="auto from name" />
          <FormTextarea control={control} name="description" label="Description" />
          <FormInput control={control} name="websiteUrl" label="Website URL" placeholder="https://" />
          <FormInput control={control} name="sortOrder" label="Sort order" type="number" />
          <FormInput
            control={control}
            name="categoryBadge"
            label="Category badge"
            placeholder="Educational, Licensed, Premium…"
          />
          <FormInput control={control} name="brandColor" label="Brand color" placeholder="#FFD400" />
          <FormCheckbox control={control} name="isActive" label="Active (visible on storefront)" />
          <FormCheckbox control={control} name="isOfficialPartner" label="Official partner badge" />
          <FormCheckbox control={control} name="showOnHomepage" label="Feature on homepage (fallback pool)" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Logos & banner</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="logoUrl" label="Primary logo URL" />
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-24 w-24 rounded-md border bg-muted/30 object-contain" />
          ) : null}
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Upload primary logo</p>
            <FileUpload
              accept="image/*"
              multiple={false}
              onFiles={async (files) => {
                const file = files[0];
                if (!file) return;
                const res = await mediaApi.upload(file);
                const asset = (res.data ?? res) as {
                  id?: string;
                  publicUrl?: string;
                  url?: string;
                };
                const url = asset.publicUrl ?? asset.url;
                if (!url) throw new Error('Upload succeeded but no URL returned');
                setValue('logoUrl', url, { shouldDirty: true });
                setLogoAssetId(asset.id ?? null);
              }}
            />
          </div>
          <FormInput control={control} name="logoDarkUrl" label="Dark logo URL" />
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Upload dark logo</p>
            <FileUpload
              accept="image/*"
              multiple={false}
              onFiles={(files) =>
                uploadImage(files, (f, v) => setValue(f, v, { shouldDirty: true }), 'logoDarkUrl')
              }
            />
          </div>
          <FormInput control={control} name="logoLightUrl" label="Light logo URL" />
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Upload light logo</p>
            <FileUpload
              accept="image/*"
              multiple={false}
              onFiles={(files) =>
                uploadImage(files, (f, v) => setValue(f, v, { shouldDirty: true }), 'logoLightUrl')
              }
            />
          </div>
          <FormInput control={control} name="bannerUrl" label="Banner URL" />
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Upload banner</p>
            <FileUpload
              accept="image/*"
              multiple={false}
              onFiles={(files) =>
                uploadImage(files, (f, v) => setValue(f, v, { shouldDirty: true }), 'bannerUrl')
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">SEO</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormInput control={control} name="metaTitle" label="Meta title" />
          <FormTextarea control={control} name="metaDescription" label="Meta description" />
        </CardContent>
      </Card>

      {errorMessage ? <p className="text-sm text-destructive">{errorMessage}</p> : null}

      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
