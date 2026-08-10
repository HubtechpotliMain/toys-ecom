'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FileUpload } from '@repo/ui/file-upload';
import { PageHeader } from '@/components/page-header';
import { FormInput, FormTextarea, FormSelect } from '@/components/forms';
import { collectionsApi, mediaApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

interface CollectionForm {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  collectionType: string;
  rulesJson: string;
  isActive: boolean;
}

export default function NewCollectionPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [imageAssetId, setImageAssetId] = useState<string | null>(null);
  const { control, handleSubmit, register, setValue } = useForm<CollectionForm>({
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      collectionType: 'manual',
      rulesJson: '{}',
      isActive: true,
    },
  });

  const mutation = useMutation({
    mutationFn: async (data: CollectionForm) => {
      let rules: Record<string, unknown> | undefined;
      try {
        rules = data.rulesJson.trim() ? JSON.parse(data.rulesJson) : undefined;
      } catch {
        throw new Error('Invalid rules JSON');
      }
      const { rulesJson: _, ...rest } = data;
      const created = await collectionsApi.create({ ...rest, rules });
      const id = (created.data as { id?: string } | undefined)?.id;
      if (id && imageAssetId) {
        await mediaApi.registerUsage(imageAssetId, { entityType: 'collection', entityId: id, field: 'imageUrl' });
      }
      return created;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.collections.all });
      toast.success('Collection created successfully');
      router.push('/collections');
    },
    onError: (err: unknown) => {
      toast.error(`Failed to create collection — ${getQueryErrorMessage(err)}`);
    },
  });

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/collections">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title="New Collection" description="Create a curated product collection" />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Collection details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4 max-w-xl">
            <FormInput control={control} name="name" label="Name" required />
            <FormInput control={control} name="slug" label="Slug" placeholder="auto from name if empty" />
            <FormTextarea control={control} name="description" label="Description" />
            <FormInput control={control} name="imageUrl" label="Image URL" />
            <FileUpload
              accept="image/*"
              multiple={false}
              onFiles={async (files) => {
                const file = files[0];
                if (!file) return;
                const presign = await mediaApi.presign({ filename: file.name, contentType: file.type, size: file.size });
                const { uploadUrl, publicUrl, key } = presign.data as { uploadUrl: string; publicUrl: string; key: string };
                await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
                const committed = await mediaApi.commit({ key, publicUrl, filename: file.name, contentType: file.type, size: file.size });
                const assetId = (committed.data as { id?: string } | undefined)?.id ?? null;
                if (assetId) setImageAssetId(assetId);
                // set imageUrl input to the DAM publicUrl so storefront uses it
                setValue('imageUrl', publicUrl, { shouldDirty: true, shouldTouch: true });
              }}
            />
            <FormSelect
              control={control}
              name="collectionType"
              label="Type"
              options={[
                { value: 'manual', label: 'Manual' },
                { value: 'rule_based', label: 'Rule based' },
                { value: 'trending', label: 'Trending' },
                { value: 'festival', label: 'Festival' },
                { value: 'marketing', label: 'Marketing' },
              ]}
            />
            <FormTextarea control={control} name="rulesJson" label="Rules (JSON)" placeholder='{"priceMax":999,"ageMin":36}' />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('isActive')} />
              Active
            </label>
            <Button type="submit" disabled={mutation.isPending}>
              Create collection
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
