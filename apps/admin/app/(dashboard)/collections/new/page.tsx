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
import {
  CollectionRulesFields,
  mergeRules,
  RULE_DRIVEN_TYPES,
  COLLECTION_TYPE_OPTIONS,
  type CollectionRules,
} from '@/components/collections/collection-rules-fields';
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
  isActive: boolean;
}

export default function NewCollectionPage() {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [imageAssetId, setImageAssetId] = useState<string | null>(null);
  const [rules, setRules] = useState<CollectionRules>({});
  const { control, handleSubmit, register, setValue, watch } = useForm<CollectionForm>({
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      collectionType: 'manual',
      isActive: true,
    },
  });

  const collectionType = watch('collectionType');

  const mutation = useMutation({
    mutationFn: async (data: CollectionForm) => {
      const merged = RULE_DRIVEN_TYPES.has(data.collectionType) ? mergeRules({}, rules) : {};
      const created = await collectionsApi.create({
        ...data,
        rules: Object.keys(merged).length ? merged : undefined,
      });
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
              options={COLLECTION_TYPE_OPTIONS}
            />
            {RULE_DRIVEN_TYPES.has(collectionType) ? (
              <CollectionRulesFields value={rules} onChange={setRules} />
            ) : (
              <p className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
                A manual collection takes its products from the picker on the edit screen. Choose
                an automatic or campaign type above to fill it from rules instead.
              </p>
            )}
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
