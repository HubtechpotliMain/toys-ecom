'use client';

import { use } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { FormInput, FormTextarea, FormSelect } from '@/components/forms';
import { collectionsApi, mediaApi, productsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { useState } from 'react';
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

export default function EditCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = getQueryClient();
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  const [imageAssetId, setImageAssetId] = useState<string | null>(null);

  const { data: collections, isLoading } = useQuery({
    queryKey: queryKeys.collections.list({}),
    queryFn: async () => {
      const res = await collectionsApi.list({ limit: 100 });
      return res.data ?? [];
    },
  });

  const collection = collections?.find((c) => c.id === id);

  const { control, handleSubmit, register, setValue } = useForm<CollectionForm>({
    values: collection
      ? {
          name: collection.name ?? '',
          slug: collection.slug ?? '',
          description: collection.description ?? '',
          imageUrl: collection.imageUrl ?? '',
          collectionType: collection.collectionType ?? 'manual',
          rulesJson: collection.rules ? JSON.stringify(collection.rules, null, 2) : '{}',
          isActive: collection.isActive ?? true,
        }
      : {
          name: '',
          slug: '',
          description: '',
          imageUrl: '',
          collectionType: 'manual',
          rulesJson: '{}',
          isActive: true,
        },
  });

  const { data: products } = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: async () => {
      const res = await productsApi.list({ limit: 100 });
      return (res.data ?? []) as Array<{ id: string; name: string }>;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: CollectionForm) => {
      let rules: Record<string, unknown> | undefined;
      try {
        rules = data.rulesJson.trim() ? JSON.parse(data.rulesJson) : undefined;
      } catch {
        throw new Error('Invalid rules JSON');
      }
      const { rulesJson: _, ...rest } = data;
      const updated = await collectionsApi.update(id, { ...rest, rules });
      if (imageAssetId) {
        await mediaApi.registerUsage(imageAssetId, { entityType: 'collection', entityId: id, field: 'imageUrl' });
      }
      return updated;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.collections.all });
      toast.success('Collection saved successfully');
    },
    onError: (err: unknown) => {
      toast.error(`Failed to save collection — ${getQueryErrorMessage(err)}`);
    },
  });

  const productsMutation = useMutation({
    mutationFn: () =>
      collectionsApi.setProducts(
        id,
        [...selectedProducts].map((productId, sortOrder) => ({ productId, sortOrder })),
      ),
    onSuccess: () => {
      toast.success('Product list updated');
    },
    onError: (err: unknown) => {
      toast.error(`Failed to update products — ${getQueryErrorMessage(err)}`);
    },
  });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!collection) return <p>Collection not found.</p>;

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/collections">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title={`Edit: ${collection.name}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit((d) => updateMutation.mutate(d))} className="space-y-4">
              <FormInput control={control} name="name" label="Name" required />
              <FormInput control={control} name="slug" label="Slug" />
              <FormTextarea control={control} name="description" label="Description" />
              <FormInput control={control} name="imageUrl" label="Image URL" />
              <div className="rounded-md border bg-muted/30 p-3">
                <p className="mb-2 text-sm font-medium">Upload collection image (DAM)</p>
                <input
                  type="file"
                  accept="image/*"
                  className="text-sm"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const presign = await mediaApi.presign({ filename: file.name, contentType: file.type, size: file.size });
                    const { uploadUrl, publicUrl, key } = presign.data as { uploadUrl: string; publicUrl: string; key: string };
                    await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
                    const committed = await mediaApi.commit({ key, publicUrl, filename: file.name, contentType: file.type, size: file.size });
                    const assetId = (committed.data as { id?: string } | undefined)?.id ?? null;
                    if (assetId) setImageAssetId(assetId);
                    setValue('imageUrl', publicUrl, { shouldDirty: true, shouldTouch: true });
                    e.target.value = '';
                  }}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  This links the image to this collection and prevents accidental deletion.
                </p>
              </div>
              <FormSelect
                control={control}
                name="collectionType"
                label="Type"
                options={[
                  { value: 'manual', label: 'Manual' },
                  { value: 'rule_based', label: 'Rule based' },
                  { value: 'trending', label: 'Trending' },
                ]}
              />
              <FormTextarea control={control} name="rulesJson" label="Rules (JSON)" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...register('isActive')} />
                Active
              </label>
              <Button type="submit" disabled={updateMutation.isPending}>
                Save changes
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Product picker</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Select products for this collection.</p>
            <div className="max-h-96 space-y-2 overflow-y-auto rounded-md border p-3">
              {products?.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedProducts.has(p.id)}
                    onChange={(e) => {
                      const next = new Set(selectedProducts);
                      if (e.target.checked) next.add(p.id);
                      else next.delete(p.id);
                      setSelectedProducts(next);
                    }}
                  />
                  <span className="truncate">{p.name}</span>
                </label>
              ))}
            </div>
            <Button
              type="button"
              onClick={() => productsMutation.mutate()}
              disabled={productsMutation.isPending || selectedProducts.size === 0}
            >
              Assign {selectedProducts.size} products
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
