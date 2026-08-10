'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { BrandForm, type BrandFormValues } from '@/components/brands/brand-form';
import { brandsApi, mediaApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

export default function NewBrandPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async ({
      values,
      logoAssetId,
    }: {
      values: BrandFormValues;
      logoAssetId: string | null;
    }) => {
      const created = await brandsApi.create({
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
      const id = (created.data as { id?: string } | undefined)?.id;
      if (id && logoAssetId) {
        await mediaApi.registerUsage(logoAssetId, {
          entityType: 'brand',
          entityId: id,
          field: 'logoUrl',
        });
      }
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.brands.all });
      toast.success('Brand created successfully');
      if (id) router.push(`/brands/${id}/edit`);
      else router.push('/brands');
    },
    onError: (err: unknown) => {
      const msg = getQueryErrorMessage(err);
      setErrorMessage(msg);
      toast.error(`Failed to create brand — ${msg}`);
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/brands">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title="New brand" description="Add a brand for product association and storefront filters" />
      <div className="max-w-2xl">
        <BrandForm
          submitLabel="Create brand"
          pending={mutation.isPending}
          errorMessage={errorMessage}
          onSubmit={async (values, logoAssetId) => {
            setErrorMessage(null);
            await mutation.mutateAsync({ values, logoAssetId });
          }}
        />
      </div>
    </>
  );
}
