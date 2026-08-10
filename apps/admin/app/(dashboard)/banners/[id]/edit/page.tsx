'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { BannerSlotDto } from '@repo/types';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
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

export default function EditBannerSlotPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const queryClient = getQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.banners.detail(id),
    queryFn: async () => {
      const res = await bannerSlotsApi.get(id);
      return res.data as BannerSlotDto;
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: BannerSlotFormValues) => {
      await bannerSlotsApi.update(id, formValuesToSlotPayload(values));
      const existingIds = new Set((data?.items ?? []).map((i) => i.id));
      const keptIds: string[] = [];

      for (const [index, item] of values.items.entries()) {
        if (!item.desktopImageUrl) continue;
        const payload = formItemToPayload(item, index);
        if (item.id && existingIds.has(item.id)) {
          await bannerSlotsApi.updateItem(id, item.id, payload);
          keptIds.push(item.id);
        } else {
          const created = await bannerSlotsApi.createItem(id, payload);
          const newId = (created.data as { id?: string } | undefined)?.id;
          if (newId) {
            keptIds.push(newId);
            if (item.desktopAssetId) {
              await mediaApi.registerUsage(item.desktopAssetId, {
                entityType: 'banner_item',
                entityId: newId,
                field: 'desktopImageUrl',
              });
            }
          }
        }
      }

      for (const existing of data?.items ?? []) {
        if (!keptIds.includes(existing.id)) {
          await bannerSlotsApi.deleteItem(id, existing.id);
        }
      }

      if (keptIds.length) {
        await bannerSlotsApi.reorderItems(id, keptIds);
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.detail(id) });
      setErrorMessage(null);
      toast.success('Banner saved successfully');
    },
    onError: (err: unknown) => {
      const msg = getQueryErrorMessage(err);
      setErrorMessage(msg);
      toast.error(`Failed to save banner — ${msg}`);
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Edit banner slot" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="Edit banner slot" />
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      </>
    );
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/banners">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader
        title={`Edit: ${data.name}`}
        description={`Position: ${data.position} · ${data.itemCount ?? data.items.length} items · ${data.items.reduce((n, i) => n + (i.impressionCount ?? 0), 0)} impressions · ${data.items.reduce((n, i) => n + (i.clickCount ?? 0), 0)} clicks`}
      />
      <div className="max-w-4xl">
        <BannerSlotForm
          defaultSlot={data}
          submitLabel="Save changes"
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
