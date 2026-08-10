'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import type { AdminBrandDetail } from '@repo/types';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { BrandForm, type BrandFormValues } from '@/components/brands/brand-form';
import { brandsApi, mediaApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

export default function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: brand, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.brands.detail(id),
    queryFn: async () => {
      const res = await brandsApi.get(id);
      return res.data as AdminBrandDetail;
    },
  });

  const formDefaults = useMemo<Partial<BrandFormValues> | undefined>(() => {
    if (!brand) return undefined;
    return {
      name: brand.name,
      slug: brand.slug,
      description: brand.description ?? '',
      logoUrl: brand.logoUrl ?? '',
      logoDarkUrl: brand.logoDarkUrl ?? '',
      logoLightUrl: brand.logoLightUrl ?? '',
      bannerUrl: brand.bannerUrl ?? '',
      brandColor: brand.brandColor ?? '',
      categoryBadge: brand.categoryBadge ?? '',
      isOfficialPartner: brand.isOfficialPartner ?? false,
      showOnHomepage: brand.showOnHomepage ?? false,
      websiteUrl: brand.websiteUrl ?? '',
      sortOrder: brand.sortOrder ?? 0,
      isActive: brand.isActive,
      metaTitle: brand.metaTitle ?? '',
      metaDescription: brand.metaDescription ?? '',
    };
  }, [brand]);

  const updateMutation = useMutation({
    mutationFn: async ({
      values,
      logoAssetId,
    }: {
      values: BrandFormValues;
      logoAssetId: string | null;
    }) => {
      await brandsApi.update(id, {
        name: values.name,
        slug: values.slug || undefined,
        description: values.description || null,
        logoUrl: values.logoUrl || null,
        logoDarkUrl: values.logoDarkUrl || null,
        logoLightUrl: values.logoLightUrl || null,
        bannerUrl: values.bannerUrl || null,
        brandColor: values.brandColor || null,
        categoryBadge: values.categoryBadge || null,
        isOfficialPartner: values.isOfficialPartner,
        showOnHomepage: values.showOnHomepage,
        websiteUrl: values.websiteUrl || null,
        sortOrder: Number(values.sortOrder) || 0,
        isActive: values.isActive,
        metaTitle: values.metaTitle || null,
        metaDescription: values.metaDescription || null,
      });
      if (logoAssetId) {
        await mediaApi.registerUsage(logoAssetId, {
          entityType: 'brand',
          entityId: id,
          field: 'logoUrl',
        });
      }
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.brands.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.brands.detail(id) });
      toast.success('Brand saved successfully');
    },
    onError: (err: unknown) => {
      const msg = getQueryErrorMessage(err);
      setErrorMessage(msg);
      toast.error(`Failed to save brand — ${msg}`);
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Edit brand" />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/brands">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader
        title={brand?.name ? `Edit ${brand.name}` : 'Edit brand'}
        description={
          brand
            ? `${brand.productCount ?? 0} product(s) linked to this brand`
            : 'Update brand details'
        }
      />
      <div className="max-w-2xl">
        {isLoading || !formDefaults ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <BrandForm
            key={brand?.id}
            defaultValues={formDefaults}
            submitLabel={updateMutation.isPending ? 'Saving…' : 'Save brand'}
            pending={updateMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={async (values, logoAssetId) => {
              setErrorMessage(null);
              await updateMutation.mutateAsync({ values, logoAssetId });
            }}
          />
        )}
      </div>
    </>
  );
}
