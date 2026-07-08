'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { CreateProductInput } from '@repo/types';
import { createProductSchema } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { ErrorState } from '@/components/error-state';
import { categoriesApi, plmApi, pricingApi, productsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { mediaApi } from '@/lib/api';

type WizardMode = 'create' | 'edit';

export function ProductWizard(props: { mode: WizardMode; productId?: string }) {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [activeStep, setActiveStep] = useState<'basic' | 'media' | 'pricing' | 'seo' | 'approval'>('basic');

  const { data: categories } = useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: async () => {
      const res = await categoriesApi.list({ limit: 200 });
      return (res.data ?? []) as { id: string; name: string }[];
    },
  });

  const productId = props.productId;

  const { data: productDetail } = useQuery({
    enabled: !!productId,
    queryKey: productId ? queryKeys.products.detail(productId) : ['products', 'detail', 'none'],
    queryFn: async () => {
      const res = await productsApi.get(productId!);
      return res.data as { variants: Array<{ id: string; sku: string; price: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null }> };
    },
  });

  const [pricingDraft, setPricingDraft] = useState<Record<string, { price: string; compareAtPrice: string; mrp: string; costPrice: string }>>({});

  useEffect(() => {
    if (!productDetail?.variants?.length) return;
    const next: Record<string, { price: string; compareAtPrice: string; mrp: string; costPrice: string }> = {};
    for (const v of productDetail.variants) {
      next[v.id] = {
        price: v.price ?? '',
        compareAtPrice: v.compareAtPrice ?? '',
        mrp: v.mrp ?? '',
        costPrice: v.costPrice ?? '',
      };
    }
    setPricingDraft(next);
  }, [productDetail?.variants]);

  const { data: draftBasic, isError: draftBasicError, refetch: refetchDraftBasic } = useQuery({
    enabled: !!productId,
    queryKey: queryKeys.plm.draft(productId ?? 'new', 'basic'),
    queryFn: async () => {
      const res = await plmApi.getDraft(productId!, 'basic');
      return (res.data ?? null) as { data?: Record<string, unknown> } | null;
    },
  });

  const defaultValues = useMemo(() => {
    const d = (draftBasic?.data ?? {}) as Partial<CreateProductInput>;
    return {
      name: d.name ?? '',
      description: d.description ?? '',
      shortDescription: d.shortDescription ?? '',
      categoryId: d.categoryId ?? '',
      basePrice: typeof d.basePrice === 'number' ? d.basePrice : 0,
      compareAtPrice: typeof d.compareAtPrice === 'number' ? d.compareAtPrice : undefined,
      hsnCode: d.hsnCode ?? '',
      gstRate: typeof d.gstRate === 'number' ? d.gstRate : 18,
      isActive: false,
      isFeatured: d.isFeatured ?? false,
      metaTitle: d.metaTitle ?? '',
      metaDescription: d.metaDescription ?? '',
    } satisfies CreateProductInput;
  }, [draftBasic]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
    getValues,
  } = useForm<CreateProductInput>({
    resolver: zodResolver(createProductSchema),
    defaultValues,
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const createMutation = useMutation({
    mutationFn: async (data: CreateProductInput) => {
      const res = await plmApi.createDraftProduct({ ...data, isActive: false });
      return res.data as { id: string };
    },
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      router.replace(`/products/${p.id}`);
    },
  });

  const saveBasicDraft = useMutation({
    mutationFn: async (data: CreateProductInput) => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.upsertDraft(productId, 'basic', data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productId ? queryKeys.plm.draft(productId, 'basic') : [] });
    },
  });

  const submitApproval = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.submitApproval(productId);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) });
      await queryClient.invalidateQueries({ queryKey: ['plm', 'quality', productId] });
    },
  });

  const approveProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.approve(productId);
    },
  });

  const publishProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.publish(productId);
    },
  });

  const { data: quality } = useQuery({
    enabled: !!productId,
    queryKey: ['plm', 'quality', productId],
    queryFn: async () => {
      const res = await plmApi.quality(productId!);
      return res.data as {
        overallScore: number;
        publishReadyPercent: number;
        badge: string;
        checklist: Array<{ key: string; label: string; status: string }>;
        missingMandatory: string[];
      };
    },
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImages, setPendingImages] = useState<Array<{ url: string; alt?: string | null; assetId?: string }>>([]);

  const uploadImages = useMutation({
    mutationFn: async (files: File[]) => {
      const added: Array<{ url: string; alt?: string | null; assetId?: string }> = [];
      for (const file of files) {
        const presign = await mediaApi.presign({ filename: file.name, contentType: file.type, size: file.size });
        const { uploadUrl, publicUrl, key } = presign.data as { uploadUrl: string; publicUrl: string; key: string };
        await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
        const committed = await mediaApi.commit({ key, publicUrl, filename: file.name, contentType: file.type, size: file.size });
        const assetId = (committed.data as { id?: string } | undefined)?.id;
        added.push({ url: publicUrl, alt: file.name, assetId });
      }
      return added;
    },
    onSuccess: (added) => {
      setPendingImages((prev) => [...prev, ...added]);
    },
  });

  const saveImages = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      const res = await plmApi.setImages(productId, pendingImages.map((i) => ({ url: i.url, alt: i.alt ?? null })));
      const assetIds = pendingImages.map((i) => i.assetId).filter((x): x is string => !!x);
      for (const assetId of assetIds) {
        await mediaApi.registerUsage(assetId, { entityType: 'product', entityId: productId, field: 'images' });
      }
      return res;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) });
    },
  });

  if (draftBasicError) {
    return (
      <>
        <PageHeader title="Product wizard" description="Draft-based product creation" />
        <ErrorState onRetry={() => refetchDraftBasic()} />
      </>
    );
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link href="/products">Back to Products</Link>
        </Button>
        {productId ? (
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleSubmit((d) => saveBasicDraft.mutate(d))}
              disabled={isSubmitting || saveBasicDraft.isPending}
            >
              Save draft
            </Button>
            <Button
              onClick={() => submitApproval.mutate()}
              disabled={submitApproval.isPending}
            >
              Submit for approval
            </Button>
          </div>
        ) : null}
      </div>

      <PageHeader
        title={props.mode === 'create' ? 'Create product' : 'Edit product'}
        description="Multi-step wizard with autosave drafts"
      />

      <Tabs value={activeStep} onValueChange={(v) => setActiveStep(v as typeof activeStep)}>
        <TabsList className="mb-4">
          <TabsTrigger value="basic">Basic</TabsTrigger>
          <TabsTrigger value="media" disabled={!productId}>Media</TabsTrigger>
          <TabsTrigger value="pricing" disabled={!productId}>Pricing</TabsTrigger>
          <TabsTrigger value="seo" disabled={!productId}>SEO</TabsTrigger>
          <TabsTrigger value="approval" disabled={!productId}>Approval</TabsTrigger>
        </TabsList>

        <TabsContent value="basic">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Basic details</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSubmit((d) => {
                  if (props.mode === 'create') createMutation.mutate(d);
                  else saveBasicDraft.mutate(d);
                })}
                className="space-y-6"
              >
                <div className="grid gap-6 md:grid-cols-2">
                  <FormInput control={control} name="name" label="Product Name" required />
                  <FormSelect
                    control={control}
                    name="categoryId"
                    label="Category"
                    required
                    options={(categories ?? []).map((c) => ({ label: c.name, value: c.id }))}
                  />
                  <FormInput control={control} name="basePrice" label="Base Price (₹)" type="number" required />
                  <FormInput control={control} name="compareAtPrice" label="Compare at Price (₹)" type="number" />
                  <FormInput control={control} name="hsnCode" label="HSN Code" />
                  <FormInput control={control} name="gstRate" label="GST Rate (%)" type="number" />
                </div>
                <FormTextarea control={control} name="shortDescription" label="Short Description" />
                <FormTextarea control={control} name="description" label="Description" rows={6} />
                <div className="flex gap-6">
                  <FormCheckbox control={control} name="isFeatured" label="Featured" />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={createMutation.isPending || saveBasicDraft.isPending}>
                    {props.mode === 'create' ? 'Create draft product' : 'Save'}
                  </Button>
                  {productId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const d = getValues();
                        saveBasicDraft.mutate(d, { onSuccess: () => setActiveStep('seo') });
                      }}
                      disabled={saveBasicDraft.isPending}
                    >
                      Save & continue
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seo">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">SEO (draft)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                SEO steps will be expanded with AI generation + approval and metadata review.
              </p>
              <Button variant="outline" disabled>
                Generate with AI
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="media">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Images</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (!files.length) return;
                  uploadImages.mutate(files);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadImages.isPending}>
                  {uploadImages.isPending ? 'Uploading…' : 'Upload images'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => saveImages.mutate()}
                  disabled={!pendingImages.length || saveImages.isPending}
                >
                  Save to product
                </Button>
              </div>

              {pendingImages.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {pendingImages.map((img) => (
                    <div key={img.url} className="rounded-md border p-2">
                      <div className="relative aspect-square overflow-hidden rounded">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt ?? 'Product image'} className="h-full w-full object-cover" />
                      </div>
                      <p className="mt-2 truncate text-xs text-muted-foreground">{img.alt ?? ''}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Upload images to build the product gallery.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pricing">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Variant pricing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {productDetail?.variants?.length ? (
                <div className="space-y-3">
                  <div className="grid gap-2 md:grid-cols-5 text-xs text-muted-foreground">
                    <div>SKU</div>
                    <div>Price</div>
                    <div>Compare at</div>
                    <div>MRP</div>
                    <div>Cost</div>
                  </div>
                  {productDetail.variants.map((v) => (
                    <VariantPricingRow
                      key={v.id}
                      variant={v}
                      draft={pricingDraft[v.id]}
                      onChange={(patch) => {
                        setPricingDraft((prev) => ({
                          ...prev,
                          [v.id]: { ...(prev[v.id] ?? { price: '', compareAtPrice: '', mrp: '', costPrice: '' }), ...patch },
                        }));
                      }}
                    />
                  ))}
                  <Button
                    type="button"
                    onClick={async () => {
                      const items = (productDetail?.variants ?? []).map((v) => {
                        const d = pricingDraft[v.id] ?? { price: '', compareAtPrice: '', mrp: '', costPrice: '' };
                        return {
                          variantId: v.id,
                          price: d.price || undefined,
                          compareAtPrice: d.compareAtPrice ? d.compareAtPrice : null,
                          mrp: d.mrp ? d.mrp : null,
                          costPrice: d.costPrice ? d.costPrice : null,
                        };
                      });
                      await pricingApi.bulkVariantPricing(items);
                      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) });
                    }}
                  >
                    Save pricing
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Create variants first, then set pricing.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="approval">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Approval & publish</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {quality ? (
                <div className="rounded-md border p-4 text-sm">
                  <p className="font-medium">Product readiness: {quality.publishReadyPercent}%</p>
                  <p className="text-muted-foreground">Quality score: {quality.overallScore}/100 ({quality.badge})</p>
                  <ul className="mt-2 space-y-1">
                    {quality.checklist.slice(0, 8).map((item) => (
                      <li key={item.key} className={item.status === 'ok' ? 'text-green-700' : item.status === 'warn' ? 'text-amber-700' : 'text-red-700'}>
                        {item.status === 'ok' ? '✓' : item.status === 'warn' ? '⚠' : '✗'} {item.label}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => submitApproval.mutate()} disabled={submitApproval.isPending}>
                  Submit for approval
                </Button>
                <Button variant="outline" onClick={() => approveProduct.mutate()} disabled={approveProduct.isPending}>
                  Approve
                </Button>
                <Button variant="outline" onClick={() => publishProduct.mutate()} disabled={publishProduct.isPending}>
                  Publish
                </Button>
                {productId ? (
                  <Button variant="ghost" asChild>
                    <Link href={`/products/${productId}/preview`}>Preview</Link>
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

function VariantPricingRow(props: {
  variant: { id: string; sku: string; price: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null };
  draft?: { price: string; compareAtPrice: string; mrp: string; costPrice: string };
  onChange: (patch: Partial<{ price: string; compareAtPrice: string; mrp: string; costPrice: string }>) => void;
}) {
  const v = props.variant;
  const d = props.draft ?? { price: v.price ?? '', compareAtPrice: v.compareAtPrice ?? '', mrp: v.mrp ?? '', costPrice: v.costPrice ?? '' };
  return (
    <div className="grid gap-2 md:grid-cols-5">
      <Input value={v.sku} readOnly />
      <Input value={d.price} inputMode="decimal" onChange={(e) => props.onChange({ price: e.target.value })} />
      <Input value={d.compareAtPrice} inputMode="decimal" onChange={(e) => props.onChange({ compareAtPrice: e.target.value })} />
      <Input value={d.mrp} inputMode="decimal" onChange={(e) => props.onChange({ mrp: e.target.value })} />
      <Input value={d.costPrice} inputMode="decimal" onChange={(e) => props.onChange({ costPrice: e.target.value })} />
    </div>
  );
}

