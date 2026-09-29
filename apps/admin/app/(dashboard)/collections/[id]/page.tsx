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
import {
  CollectionRulesFields,
  mergeRules,
  parseRules,
  RULE_DRIVEN_TYPES,
  COLLECTION_TYPE_OPTIONS,
  type CollectionRules,
} from '@/components/collections/collection-rules-fields';
import { collectionsApi, mediaApi, productsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

interface CollectionForm {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  collectionType: string;
  isActive: boolean;
}

/** Rule keys this form owns; the rest of the stored object passes through. */
const RULE_KEYS = [
  'minDiscountPercent',
  'priceMin',
  'priceMax',
  'categorySlug',
  'brandSlug',
  'featured',
  'inStock',
  'sort',
  'limit',
] as const;

function toRuleFields(stored: Record<string, unknown>): CollectionRules {
  const out: Record<string, unknown> = {};
  for (const key of RULE_KEYS) if (stored[key] !== undefined) out[key] = stored[key];
  return out as CollectionRules;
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
  const storedRules = parseRules(collection?.rules);
  const [rules, setRules] = useState<CollectionRules>({});

  // Seed the rule fields once the collection row arrives. Keyed on the id so
  // it does not clobber edits when the list query refetches in the background.
  useEffect(() => {
    if (collection) setRules(toRuleFields(parseRules(collection.rules)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed once per collection
  }, [collection?.id]);

  const { control, handleSubmit, register, setValue, watch } = useForm<CollectionForm>({
    values: collection
      ? {
          name: collection.name ?? '',
          slug: collection.slug ?? '',
          description: collection.description ?? '',
          imageUrl: collection.imageUrl ?? '',
          collectionType: collection.collectionType ?? 'manual',
          isActive: collection.isActive ?? true,
        }
      : {
          name: '',
          slug: '',
          description: '',
          imageUrl: '',
          collectionType: 'manual',
          isActive: true,
        },
  });

  const collectionType = watch('collectionType');

  /**
   * Current membership. The picker posts the WHOLE list back and
   * setCollectionProducts deletes before it inserts, so starting from an empty
   * selection (as this screen used to) meant opening Best Sellers, ticking one
   * product and saving wiped the other thirteen.
   */
  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: queryKeys.collections.products(id),
    queryFn: async () => {
      const res = await collectionsApi.getProducts(id);
      return res.data ?? [];
    },
  });

  useEffect(() => {
    if (members) setSelectedProducts(new Set(members.map((m) => m.productId)));
  }, [members]);

  const { data: products } = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: async () => {
      const res = await productsApi.list({ limit: 100 });
      return (res.data ?? []) as Array<{ id: string; name: string }>;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: CollectionForm) => {
      const updated = await collectionsApi.update(id, {
        ...data,
        rules: mergeRules(storedRules, rules),
      });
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
      queryClient.invalidateQueries({ queryKey: queryKeys.collections.products(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.collections.all });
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
                options={COLLECTION_TYPE_OPTIONS}
              />
              {RULE_DRIVEN_TYPES.has(collectionType) ? (
                <CollectionRulesFields value={rules} onChange={setRules} />
              ) : (
                <p className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
                  This collection shows exactly the products selected in the picker.
                </p>
              )}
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
            <p className="text-sm text-muted-foreground">
              {membersLoading
                ? 'Loading current products…'
                : `Ticked products are the collection's current contents (${selectedProducts.size}). Saving replaces the whole list.`}
            </p>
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
              disabled={productsMutation.isPending || membersLoading}
            >
              Save {selectedProducts.size} products
            </Button>
            <p className="text-xs text-muted-foreground">
              Saving zero products empties the collection; a rule-based collection then falls
              back to its rules.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
