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
import { Badge } from '@repo/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { ErrorState } from '@/components/error-state';
import { BrandCreateDialog } from '@/components/products/brand-create-dialog';
import { categoriesApi, inventoryApi, plmApi, pricingApi, productsApi, mediaApi, brandsApi, aiApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

type WizardMode = 'create' | 'edit';
type WizardStep = 'basic' | 'media' | 'pricing' | 'seo' | 'approval' | 'variants';

type ProductDetail = {
  id: string;
  name?: string;
  status?: string;
  isActive?: boolean;
  description?: string | null;
  shortDescription?: string | null;
  category?: { id: string };
  brand?: { id: string; name?: string } | null;
  basePrice?: string;
  compareAtPrice?: string | null;
  hsnCode?: string | null;
  gstRate?: string | null;
  isFeatured?: boolean;
  metaTitle?: string | null;
  metaDescription?: string | null;
  images?: Array<{ url: string; alt?: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    price: string;
    compareAtPrice?: string | null;
    mrp?: string | null;
    costPrice?: string | null;
    stockQty?: number;
  }>;
};

function actionMessage(error: unknown, fallback: string) {
  return getQueryErrorMessage(error) || fallback;
}

export function ProductWizard(props: { mode: WizardMode; productId?: string }) {
  const router = useRouter();
  const queryClient = getQueryClient();
  const [activeStep, setActiveStep] = useState<WizardStep>('basic');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});
  const [aiSeoLoading, setAiSeoLoading] = useState(false);
  const [brandDialogOpen, setBrandDialogOpen] = useState(false);

  const { data: categories } = useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: async () => {
      const res = await categoriesApi.list({ limit: 200 });
      return (res.data ?? []) as { id: string; name: string }[];
    },
  });

  const { data: brands } = useQuery({
    queryKey: ['brands', 'list', 'wizard'],
    queryFn: async () => {
      const res = await brandsApi.list({ limit: 200 });
      const payload = res.data as
        | Array<{ id: string; name: string; isActive?: boolean }>
        | { data: Array<{ id: string; name: string; isActive?: boolean }> }
        | undefined;
      const items = Array.isArray(payload)
        ? payload
        : payload && Array.isArray(payload.data)
          ? payload.data
          : [];
      return items.filter((b) => b.isActive !== false);
    },
  });

  const productId = props.productId;

  useEffect(() => {
    if (!productId) return;
    void plmApi
      .ensureSkeleton(productId)
      .then(async () => {
        await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(productId) });
      })
      .catch((err) => {
        setActionError(actionMessage(err, 'Could not prepare product variants'));
      });
  }, [productId, queryClient]);

  const { data: productDetail, refetch: refetchProduct } = useQuery({
    enabled: !!productId,
    queryKey: productId ? queryKeys.products.detail(productId) : ['products', 'detail', 'none'],
    queryFn: async () => {
      const res = await productsApi.get(productId!);
      return res.data as ProductDetail;
    },
  });

  const status = productDetail?.status ?? 'draft';

  const [pricingDraft, setPricingDraft] = useState<
    Record<string, { price: string; compareAtPrice: string; mrp: string; costPrice: string }>
  >({});

  useEffect(() => {
    if (!productDetail?.variants?.length) return;
    const next: Record<string, { price: string; compareAtPrice: string; mrp: string; costPrice: string }> = {};
    const stock: Record<string, string> = {};
    for (const v of productDetail.variants) {
      next[v.id] = {
        price: v.price ?? '',
        compareAtPrice: v.compareAtPrice ?? '',
        mrp: v.mrp ?? '',
        costPrice: v.costPrice ?? '',
      };
      stock[v.id] = String(v.stockQty ?? 0);
    }
    setPricingDraft(next);
    setStockDraft(stock);
  }, [productDetail?.variants]);

  useEffect(() => {
    if (!productDetail) return;
    setSeoTitle(productDetail.metaTitle ?? '');
    setSeoDescription(productDetail.metaDescription ?? '');
  }, [productDetail?.metaTitle, productDetail?.metaDescription, productDetail]);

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
    const p = productDetail;

    const basePriceNum =
      typeof d.basePrice === 'number' ? d.basePrice : p?.basePrice ? Number(p.basePrice) : 0;
    const compareNum =
      typeof d.compareAtPrice === 'number'
        ? d.compareAtPrice
        : p?.compareAtPrice
          ? Number(p.compareAtPrice)
          : undefined;

    return {
      name: d.name || p?.name || '',
      description: d.description || p?.description || '',
      shortDescription: d.shortDescription || p?.shortDescription || '',
      categoryId: d.categoryId || p?.category?.id || '',
      brandId: d.brandId || p?.brand?.id || '',
      basePrice: Number.isFinite(basePriceNum) ? basePriceNum : 0,
      compareAtPrice: compareNum != null && Number.isFinite(compareNum) ? compareNum : undefined,
      hsnCode: d.hsnCode || p?.hsnCode || '',
      gstRate: typeof d.gstRate === 'number' ? d.gstRate : p?.gstRate ? Number(p.gstRate) : 18,
      isActive: false,
      isFeatured: d.isFeatured ?? p?.isFeatured ?? false,
      metaTitle: d.metaTitle || p?.metaTitle || '',
      metaDescription: d.metaDescription || p?.metaDescription || '',
    } satisfies CreateProductInput;
  }, [draftBasic, productDetail]);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
    getValues,
  } = useForm<CreateProductInput>({
    resolver: zodResolver(createProductSchema),
    defaultValues,
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const invalidateProduct = async () => {
    if (!productId) return;
    await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(productId) });
    await queryClient.invalidateQueries({ queryKey: ['plm', 'quality', productId] });
    await queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    await queryClient.invalidateQueries({ queryKey: ['plm'] });
  };

  const createMutation = useMutation({
    mutationFn: async (data: CreateProductInput) => {
      const res = await plmApi.createDraftProduct({ ...data, isActive: false });
      return res.data as { id: string };
    },
    onSuccess: (p) => {
      setActionSuccess('Draft product created');
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      router.replace(`/products/${p.id}`);
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not create product'));
      setActionSuccess(null);
    },
  });

  const saveBasicDraft = useMutation({
    mutationFn: async (data: CreateProductInput) => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.upsertDraft(productId, 'basic', data);
    },
    onSuccess: async () => {
      setActionSuccess('Basic details saved');
      setActionError(null);
      await queryClient.invalidateQueries({
        queryKey: productId ? queryKeys.plm.draft(productId, 'basic') : [],
      });
      await invalidateProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not save draft'));
      setActionSuccess(null);
    },
  });

  const saveSeo = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      const basic = getValues();
      return plmApi.upsertDraft(productId, 'seo', {
        ...basic,
        metaTitle: seoTitle,
        metaDescription: seoDescription,
      });
    },
    onSuccess: async () => {
      setActionSuccess('SEO saved');
      setActionError(null);
      await invalidateProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not save SEO'));
      setActionSuccess(null);
    },
  });

  const submitApproval = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.submitApproval(productId, { override: true });
    },
    onSuccess: async () => {
      setActionSuccess('Submitted for approval');
      setActionError(null);
      await invalidateProduct();
      await refetchProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not submit for approval'));
      setActionSuccess(null);
    },
  });

  const approveProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.approve(productId, { override: true });
    },
    onSuccess: async () => {
      setActionSuccess('Product approved');
      setActionError(null);
      await invalidateProduct();
      await refetchProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not approve product'));
      setActionSuccess(null);
    },
  });

  const publishProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.publish(productId, { override: true });
    },
    onSuccess: async () => {
      setActionSuccess('Product published');
      setActionError(null);
      await invalidateProduct();
      await refetchProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not publish product'));
      setActionSuccess(null);
    },
  });

  const unpublishProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.unpublish(productId);
    },
    onSuccess: async () => {
      setActionSuccess('Product unpublished');
      setActionError(null);
      await invalidateProduct();
      await refetchProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not unpublish'));
      setActionSuccess(null);
    },
  });

  const archiveProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.archive(productId);
    },
    onSuccess: async () => {
      setActionSuccess('Product archived');
      setActionError(null);
      await invalidateProduct();
      router.push('/products');
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not archive'));
      setActionSuccess(null);
    },
  });

  const deleteProduct = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      return plmApi.delete(productId);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      await queryClient.invalidateQueries({ queryKey: ['plm'] });
      router.push('/products');
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not delete product'));
      setActionSuccess(null);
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
        checklist: Array<{ key: string; label: string; status: string; suggestion?: string }>;
        missingMandatory: string[];
      };
    },
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImages, setPendingImages] = useState<Array<{ url: string; alt?: string | null; assetId?: string }>>([]);

  const uploadImages = useMutation({
    mutationFn: async (files: File[]) => {
      if (!productId) throw new Error('Save the product draft first, then upload images');
      const added: Array<{ url: string; alt?: string | null; assetId?: string }> = [];
      for (const file of files) {
        // Prefer API-proxied upload — browser→R2 PUT often fails (CORS / opaque 5xx).
        const res = await mediaApi.upload(file);
        const asset = (res.data ?? res) as {
          id?: string;
          publicUrl?: string;
          url?: string;
          filename?: string;
        };
        const url = asset.publicUrl ?? asset.url;
        if (!url) throw new Error('Upload succeeded but no image URL was returned');
        added.push({
          url,
          alt: file.name.replace(/\.[^.]+$/, '') || file.name,
          assetId: asset.id,
        });
      }

      // Attach immediately so quality checklist / readiness update without a second click.
      const existing = productDetail?.images ?? [];
      const merged = [
        ...existing.map((i) => ({ url: i.url, alt: i.alt ?? null })),
        ...added.map((i) => ({ url: i.url, alt: i.alt ?? null })),
      ];
      await plmApi.setImages(productId, merged);

      for (const assetId of added.map((i) => i.assetId).filter((x): x is string => !!x)) {
        try {
          await mediaApi.registerUsage(assetId, { entityType: 'product', entityId: productId, field: 'images' });
        } catch {
          // Usage tracking is best-effort.
        }
      }
      return added;
    },
    onSuccess: async (added) => {
      setPendingImages([]);
      setActionError(null);
      setActionSuccess(`${added.length} image${added.length === 1 ? '' : 's'} uploaded and saved to product`);
      await invalidateProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Image upload failed'));
      setActionSuccess(null);
    },
  });

  const saveImages = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing productId');
      const res = await plmApi.setImages(
        productId,
        pendingImages.map((i) => ({ url: i.url, alt: i.alt ?? null })),
      );
      const assetIds = pendingImages.map((i) => i.assetId).filter((x): x is string => !!x);
      for (const assetId of assetIds) {
        try {
          await mediaApi.registerUsage(assetId, { entityType: 'product', entityId: productId, field: 'images' });
        } catch {
          // Usage tracking is best-effort; product images are already saved.
        }
      }
      return res;
    },
    onSuccess: async () => {
      setActionSuccess('Images saved to product');
      setActionError(null);
      setPendingImages([]);
      await invalidateProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not save images'));
      setActionSuccess(null);
    },
  });

  const savePricing = useMutation({
    mutationFn: async () => {
      if (!productId || !productDetail?.variants?.length) throw new Error('No variants');
      const items = productDetail.variants.map((v) => {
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

      for (const v of productDetail.variants) {
        const desired = Number(stockDraft[v.id] ?? 0);
        if (!Number.isFinite(desired) || desired < 0) continue;
        let current = Number(v.stockQty ?? 0);
        try {
          const inv = await inventoryApi.get(v.id);
          current = Number((inv.data as { quantity?: number } | undefined)?.quantity ?? current);
        } catch {
          // inventory row may be new; adjust from known stockQty
        }
        const change = Math.trunc(desired - current);
        if (change !== 0) {
          await inventoryApi.adjust(v.id, change, 'manual_adjustment', 'Wizard stock update');
        }
      }
    },
    onSuccess: async () => {
      setActionSuccess('Pricing and stock saved');
      setActionError(null);
      await invalidateProduct();
    },
    onError: (err) => {
      setActionError(actionMessage(err, 'Could not save pricing/stock'));
      setActionSuccess(null);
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

  const canSubmit = status === 'draft' || status === 'changes_requested';
  const canApprove = status === 'pending_approval';
  const canPublish = status === 'approved' || status === 'scheduled';
  const canUnpublish = status === 'published';
  const canArchive = status === 'published';

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link href="/products">Back to Products</Link>
        </Button>
        {productId ? (
          <div className="flex flex-wrap gap-2">
            {status ? <Badge variant="secondary">{status}</Badge> : null}
            <Button
              variant="outline"
              onClick={handleSubmit((d) => saveBasicDraft.mutate(d))}
              disabled={isSubmitting || saveBasicDraft.isPending}
            >
              Save draft
            </Button>
            <Button
              onClick={() => submitApproval.mutate()}
              disabled={!canSubmit || submitApproval.isPending}
            >
              Submit for approval
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (window.confirm('Soft-delete this product? It can be restored later from bulk operations.')) {
                  deleteProduct.mutate();
                }
              }}
              disabled={deleteProduct.isPending}
            >
              Delete
            </Button>
          </div>
        ) : null}
      </div>

      <PageHeader
        title={props.mode === 'create' ? 'Create product' : 'Edit product'}
        description="Multi-step wizard — save each step to update the catalog product"
      />

      {actionError ? (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {actionError}
        </div>
      ) : actionSuccess ? (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {actionSuccess}
        </div>
      ) : null}

      <Tabs value={activeStep} onValueChange={(v) => setActiveStep(v as WizardStep)}>
        <TabsList className="mb-4 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="basic">Basic</TabsTrigger>
          <TabsTrigger value="media" disabled={!productId}>
            Media
          </TabsTrigger>
          <TabsTrigger value="variants" disabled={!productId}>
            Variants
          </TabsTrigger>
          <TabsTrigger value="pricing" disabled={!productId}>
            Pricing & stock
          </TabsTrigger>
          <TabsTrigger value="seo" disabled={!productId}>
            SEO
          </TabsTrigger>
          <TabsTrigger value="approval" disabled={!productId}>
            Approval
          </TabsTrigger>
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
                  <FormSelect
                    control={control}
                    name="brandId"
                    label="Brand"
                    required
                    options={(brands ?? []).map((b) => ({ label: b.name, value: b.id }))}
                  />
                  <div className="flex items-end">
                    <Button type="button" variant="outline" className="w-full" onClick={() => setBrandDialogOpen(true)}>
                      + Create new brand
                    </Button>
                  </div>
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
                      onClick={handleSubmit((d) => {
                        saveBasicDraft.mutate(d, {
                          onSuccess: () => {
                            setActionSuccess('Basic details saved');
                            setActionError(null);
                            setActiveStep('media');
                          },
                        });
                      })}
                      disabled={saveBasicDraft.isPending}
                    >
                      Save & continue
                    </Button>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  Tip: add both short and long descriptions — they are required before publish.
                </p>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seo">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">SEO metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Meta title</label>
                <Input
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Product name | Brand"
                  maxLength={255}
                />
                <p className="text-xs text-muted-foreground">{seoTitle.length}/255 characters</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Meta description</label>
                <textarea
                  className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Short summary for search engines"
                  maxLength={500}
                />
                <p className="text-xs text-muted-foreground">{seoDescription.length}/500 characters</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => saveSeo.mutate()} disabled={saveSeo.isPending}>
                  {saveSeo.isPending ? 'Saving…' : 'Save SEO'}
                </Button>
                {productId ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={aiSeoLoading || !productId}
                    onClick={async () => {
                      if (!productId) return;
                      setAiSeoLoading(true);
                      setActionError(null);
                      try {
                        const res = await aiApi.seoProductMeta({
                          productId,
                          fields: ['meta_title', 'meta_description'],
                        });
                        const payload = res.data as { history?: { metaTitle?: string | null; metaDescription?: string | null }; metaTitle?: string; metaDescription?: string } | null;
                        const metaTitle = payload?.history?.metaTitle ?? payload?.metaTitle;
                        const metaDescription = payload?.history?.metaDescription ?? payload?.metaDescription;
                        if (metaTitle) setSeoTitle(metaTitle);
                        if (metaDescription) setSeoDescription(metaDescription);
                        setActionError(null); // Clear any old errors — populated fields indicate success
                      } catch (err) {
                        setActionError(actionMessage(err, 'AI SEO generation failed'));
                      } finally {
                        setAiSeoLoading(false);
                      }
                    }}
                  >
                    {aiSeoLoading ? '✨ Generating…' : '✨ AI Generate'}
                  </Button>
                ) : null}
                <Button type="button" variant="outline" onClick={() => setActiveStep('approval')}>
                  Continue to approval
                </Button>
              </div>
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
                <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadImages.isPending || !productId}>
                  {uploadImages.isPending ? 'Uploading…' : 'Upload images'}
                </Button>
                {pendingImages.length ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => saveImages.mutate()}
                    disabled={saveImages.isPending}
                  >
                    Save pending to product
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" onClick={() => setActiveStep('pricing')}>
                  Continue
                </Button>
              </div>

              {!productId ? (
                <p className="text-sm text-amber-700">Create/save the product draft on Basic first, then upload images.</p>
              ) : null}

              {(productDetail?.images?.length || pendingImages.length) ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(productDetail?.images ?? []).map((img) => (
                    <div key={`saved-${img.url}`} className="rounded-md border p-2">
                      <div className="relative aspect-square overflow-hidden rounded">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt ?? 'Product image'} className="h-full w-full object-cover" />
                      </div>
                      <p className="mt-2 truncate text-xs text-muted-foreground">{img.alt ?? 'Saved'}</p>
                    </div>
                  ))}
                  {pendingImages.map((img) => (
                    <div key={`pending-${img.url}`} className="rounded-md border border-dashed p-2">
                      <div className="relative aspect-square overflow-hidden rounded">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt ?? 'Product image'} className="h-full w-full object-cover" />
                      </div>
                      <p className="mt-2 truncate text-xs text-muted-foreground">Pending — {img.alt ?? ''}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Upload images to build the product gallery. They are saved to the product automatically.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="variants">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Variants</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Each product gets a default variant on create. Manage SKU, barcode, price, and stock in Pricing &amp;
                stock. Use Bulk Operations or the Attributes module for multi-option matrices.
              </p>
              {productDetail?.variants?.length ? (
                <ul className="divide-y rounded-md border">
                  {productDetail.variants.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <div>
                        <p className="font-medium">{v.sku}</p>
                        <p className="text-xs text-muted-foreground">₹{v.price}</p>
                      </div>
                      <Badge variant="outline">Stock {v.stockQty ?? 0}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No variants yet — skeleton creation may still be running.</p>
              )}
              <Button type="button" variant="outline" onClick={() => setActiveStep('pricing')}>
                Edit pricing & stock
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pricing">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Variant pricing & stock</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {productDetail?.variants?.length ? (
                <div className="space-y-3">
                  <div className="grid gap-2 text-xs text-muted-foreground md:grid-cols-6">
                    <div>SKU</div>
                    <div>Price</div>
                    <div>Compare at</div>
                    <div>MRP</div>
                    <div>Cost</div>
                    <div>Stock</div>
                  </div>
                  {productDetail.variants.map((v) => (
                    <VariantPricingRow
                      key={v.id}
                      variant={v}
                      draft={pricingDraft[v.id]}
                      stock={stockDraft[v.id] ?? '0'}
                      onChange={(patch) => {
                        setPricingDraft((prev) => ({
                          ...prev,
                          [v.id]: {
                            ...(prev[v.id] ?? { price: '', compareAtPrice: '', mrp: '', costPrice: '' }),
                            ...patch,
                          },
                        }));
                      }}
                      onStockChange={(value) => {
                        setStockDraft((prev) => ({ ...prev, [v.id]: value }));
                      }}
                    />
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={() => savePricing.mutate()} disabled={savePricing.isPending}>
                      {savePricing.isPending ? 'Saving…' : 'Save pricing & stock'}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setActiveStep('seo')}>
                      Continue to SEO
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Preparing default variant… If this persists, click Save draft on Basic and refresh.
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
                  <p className="text-muted-foreground">
                    Quality score: {quality.overallScore}/100 ({quality.badge})
                  </p>
                  {quality.missingMandatory?.length ? (
                    <p className="mt-2 text-red-700">
                      Missing before publish: {quality.missingMandatory.join(', ')}
                    </p>
                  ) : (
                    <p className="mt-2 text-green-700">All mandatory fields complete.</p>
                  )}
                  <ul className="mt-2 space-y-1">
                    {quality.checklist.map((item) => (
                      <li
                        key={item.key}
                        className={
                          item.status === 'ok'
                            ? 'text-green-700'
                            : item.status === 'warn'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {item.status === 'ok' ? '✓' : item.status === 'warn' ? '⚠' : '✗'} {item.label}
                        {item.suggestion && item.status !== 'ok' ? (
                          <span className="text-muted-foreground"> — {item.suggestion}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Flow: complete checklist → Submit → Approve → Publish. Publish needs readiness ≥ 90% and
                    quality ≥ 85.
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => submitApproval.mutate()} disabled={!canSubmit || submitApproval.isPending}>
                  Submit for approval
                </Button>
                <Button
                  variant="outline"
                  onClick={() => approveProduct.mutate()}
                  disabled={!canApprove || approveProduct.isPending}
                >
                  Approve
                </Button>
                <Button
                  variant="outline"
                  onClick={() => publishProduct.mutate()}
                  disabled={!canPublish || publishProduct.isPending}
                >
                  Publish
                </Button>
                <Button
                  variant="outline"
                  onClick={() => unpublishProduct.mutate()}
                  disabled={!canUnpublish || unpublishProduct.isPending}
                >
                  Unpublish
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    if (window.confirm('Archive this published product?')) archiveProduct.mutate();
                  }}
                  disabled={!canArchive || archiveProduct.isPending}
                >
                  Archive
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

      <BrandCreateDialog
        open={brandDialogOpen}
        onOpenChange={setBrandDialogOpen}
        onCreated={(brand) => {
          setValue('brandId', brand.id, { shouldDirty: true, shouldValidate: true });
          setActionSuccess(`Brand “${brand.name}” created and selected`);
        }}
      />
    </>
  );
}

function VariantPricingRow(props: {
  variant: { id: string; sku: string; price: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null };
  draft?: { price: string; compareAtPrice: string; mrp: string; costPrice: string };
  stock: string;
  onChange: (patch: Partial<{ price: string; compareAtPrice: string; mrp: string; costPrice: string }>) => void;
  onStockChange: (value: string) => void;
}) {
  const v = props.variant;
  const d = props.draft ?? {
    price: v.price ?? '',
    compareAtPrice: v.compareAtPrice ?? '',
    mrp: v.mrp ?? '',
    costPrice: v.costPrice ?? '',
  };
  return (
    <div className="grid gap-2 md:grid-cols-6">
      <Input value={v.sku} readOnly />
      <Input value={d.price} inputMode="decimal" onChange={(e) => props.onChange({ price: e.target.value })} />
      <Input
        value={d.compareAtPrice}
        inputMode="decimal"
        onChange={(e) => props.onChange({ compareAtPrice: e.target.value })}
      />
      <Input value={d.mrp} inputMode="decimal" onChange={(e) => props.onChange({ mrp: e.target.value })} />
      <Input value={d.costPrice} inputMode="decimal" onChange={(e) => props.onChange({ costPrice: e.target.value })} />
      <Input value={props.stock} inputMode="numeric" onChange={(e) => props.onStockChange(e.target.value)} />
    </div>
  );
}
