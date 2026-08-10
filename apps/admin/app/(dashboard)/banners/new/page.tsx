'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import {
  BannerSlotForm,
  formItemToPayload,
  formValuesToSlotPayload,
  type BannerSlotFormValues,
} from '@/components/banners/banner-slot-form';
import { bannerSlotsApi, mediaApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

export default function NewBannerSlotPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (values: BannerSlotFormValues) => {
      const created = await bannerSlotsApi.create(formValuesToSlotPayload(values));
      const slot = created.data as { id?: string } | undefined;
      const id = slot?.id;
      if (!id) throw new Error('Failed to create slot');

      for (const [index, item] of values.items.entries()) {
        if (!item.desktopImageUrl) continue;
        const itemRes = await bannerSlotsApi.createItem(id, formItemToPayload(item, index));
        const itemId = (itemRes.data as { id?: string } | undefined)?.id;
        if (itemId && item.desktopAssetId) {
          await mediaApi.registerUsage(item.desktopAssetId, {
            entityType: 'banner_item',
            entityId: itemId,
            field: 'desktopImageUrl',
          });
        }
      }
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.banners.all });
      toast.success('Banner slot created successfully');
      router.push(`/banners/${id}/edit`);
    },
    onError: (err: unknown) => {
      const msg = getQueryErrorMessage(err);
      setErrorMessage(msg);
      toast.error(`Failed to create banner — ${msg}`);
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/banners">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title="New banner slot" description="Define position, layout, and creatives" />
      <div className="max-w-4xl">
        <BannerSlotForm
          submitLabel="Create slot"
          pending={mutation.isPending}
          errorMessage={errorMessage}
          onSubmit={async (values) => {
            setErrorMessage(null);
            await mutation.mutateAsync(values);
          }}
        />
      </div>
    </>
  );
}
