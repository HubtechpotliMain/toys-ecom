'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { BrandCreateDialog } from '@/components/products/brand-create-dialog';
import { generateSeoForProducts } from '@/lib/ai-seo-job';
import { brandsApi, categoriesApi, inventoryApi, mediaApi, pimApi, plmApi, pricingApi, productsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import type { DynamicFormSchema, ProductIntelligence, ProductPreviewResponse, ProductTemplate } from '@repo/types';
import { WIZARD_STEP_LABELS, WIZARD_STEPS, type WizardStepId } from './wizard-config';
import { ProductHealthPanel } from './ProductHealthPanel';
import { AiAssistantDrawer } from './AiAssistantDrawer';
import { DynamicAttributeForm } from './DynamicAttributeForm';
import { ProductPreviewStep } from './ProductPreviewStep';

type WizardMode = 'create' | 'edit';

/**
 * Configuration-driven Product Wizard.
 * Does NOT know about RC Cars, Soft Toys, STEM, or Ride-On.
 * Renders from Templates → Types → Attribute Sets → Brand Defaults → Catalog Rules.
 */
export function EnterpriseProductWizard(props: { mode: WizardMode; productId?: string }) {
  const router = useRouter();
  const qc = getQueryClient();
  const productId = props.productId;

  const [step, setStep] = useState<WizardStepId>(productId ? 'basic' : 'template');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [brandDialogOpen, setBrandDialogOpen] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [aiBusy, setAiBusy] = useState(false);

  // Basic fields (identity only — not toy-specific)
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [compareAt, setCompareAt] = useState('');
  const [hsn, setHsn] = useState('');
  const [gst, setGst] = useState('18');
  const [shortDesc, setShortDesc] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);

  // Dynamic attributes
  const [attrValues, setAttrValues] = useState<Record<string, unknown>>({});

  // SEO (employee-facing 3 fields)
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');

  // Compliance / gifting (generic keys — values freeform)
  const [compliance, setCompliance] = useState<Record<string, string>>({});
  const [giftOccasions, setGiftOccasions] = useState('');

  // Content sections (keys from template seeds / rules — generic)
  const [contentDraft, setContentDraft] = useState<Record<string, string>>({});

  const msg = (e: unknown, fallback: string) => getQueryErrorMessage(e) || fallback;

  const templatesQ = useQuery({
    queryKey: ['pim', 'templates'],
    queryFn: async () => ((await pimApi.templates()).data ?? []) as ProductTemplate[],
  });

  const categoriesQ = useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: async () => {
      const res = await categoriesApi.list({ limit: 200 });
      return (res.data ?? []) as { id: string; name: string }[];
    },
  });

  const brandsQ = useQuery({
    queryKey: ['brands', 'wizard'],
    queryFn: async () => {
      const res = await brandsApi.list({ limit: 200 });
      const payload = res.data as Array<{ id: string; name: string; isActive?: boolean }> | { data: Array<{ id: string; name: string }> };
      const items = Array.isArray(payload) ? payload : payload?.data ?? [];
      return items.filter((b) => (b as { isActive?: boolean }).isActive !== false);
    },
  });

  const productQ = useQuery({
    enabled: !!productId,
    queryKey: productId ? queryKeys.products.detail(productId) : ['products', 'none'],
    queryFn: async () => {
      const res = await productsApi.get(productId!);
      return res.data as {
        id: string;
        name?: string;
        status?: string;
        shortDescription?: string | null;
        description?: string | null;
        category?: { id: string };
        brand?: { id: string } | null;
        basePrice?: string;
        compareAtPrice?: string | null;
        hsnCode?: string | null;
        gstRate?: string | null;
        isFeatured?: boolean;
        metaTitle?: string | null;
        metaDescription?: string | null;
        variants?: Array<{
          id: string;
          sku: string;
          price: string;
          compareAtPrice?: string | null;
          mrp?: string | null;
          costPrice?: string | null;
          stockQty?: number;
          attributes?: Record<string, string>;
        }>;
        images?: Array<{ url: string; alt?: string | null }>;
      };
    },
  });

  const formQ = useQuery({
    enabled: !!productId || (!!categoryId && !!brandId),
    queryKey: ['pim', 'form', categoryId, brandId, productId],
    queryFn: async () => {
      const res = await pimApi.form({
        categoryId: categoryId || undefined,
        brandId: brandId || undefined,
        productId: productId || undefined,
      });
      return res.data as DynamicFormSchema & { rules?: { requiredAttributes: string[] } };
    },
  });

  const healthQ = useQuery({
    enabled: !!productId,
    queryKey: ['pim', 'intelligence', productId],
    queryFn: async () => {
      try {
        await pimApi.computeIntelligence(productId!);
      } catch {
        /* compute best-effort */
      }
      const res = await pimApi.intelligence(productId!);
      return res.data as ProductIntelligence | null;
    },
    refetchInterval: 30_000,
  });

  const previewMetaQ = useQuery({
    enabled: !!productId && (step === 'preview' || step === 'approval'),
    queryKey: ['pim', 'preview-meta', productId],
    queryFn: async () => {
      const res = await pimApi.preview(productId!, 'desktop');
      return res.data as ProductPreviewResponse;
    },
  });

  useEffect(() => {
    const p = productQ.data;
    if (!p) return;
    setName(p.name ?? '');
    setShortDesc(p.shortDescription ?? '');
    setDescription(p.description ?? '');
    setCategoryId(p.category?.id ?? '');
    setBrandId(p.brand?.id ?? '');
    setBasePrice(p.basePrice ?? '');
    setCompareAt(p.compareAtPrice ?? '');
    setHsn(p.hsnCode ?? '');
    setGst(p.gstRate ?? '18');
    setFeatured(Boolean(p.isFeatured));
    setMetaTitle(p.metaTitle ?? '');
    setMetaDescription(p.metaDescription ?? '');
  }, [productQ.data]);

  useEffect(() => {
    if (!productId) return;
    void pimApi.seo(productId).then((res) => {
      const s = res.data as { focusKeyword?: string | null; metaTitle?: string | null; metaDescription?: string | null } | null;
      if (s?.focusKeyword) setFocusKeyword(s.focusKeyword);
      if (s?.metaTitle) setMetaTitle(s.metaTitle);
      if (s?.metaDescription) setMetaDescription(s.metaDescription);
    });
    void pimApi.extension(productId).then((res) => {
      const e = res.data as { shortName?: string | null } | null;
      if (e?.shortName) setShortName(e.shortName);
    });
    void pimApi.attributeValues(productId).then((res) => {
      const rows = (res.data ?? []) as Array<{
        attributeId: string;
        valueText?: string | null;
        valueNumber?: string | null;
        valueBoolean?: boolean | null;
        valueJson?: unknown;
      }>;
      const next: Record<string, unknown> = {};
      for (const r of rows) {
        next[r.attributeId] = r.valueText ?? r.valueNumber ?? r.valueBoolean ?? r.valueJson ?? null;
      }
      setAttrValues(next);
    });
  }, [productId]);

  const applyTemplate = (t: ProductTemplate) => {
    setTemplateId(t.id);
    const defaults = (t.defaults ?? {}) as Record<string, unknown>;
    if (defaults.gstRate != null) setGst(String(defaults.gstRate));
    if (defaults.hsnCode != null) setHsn(String(defaults.hsnCode));
    const seeds = (t.contentSeeds ?? {}) as { sections?: string[] };
    const draft: Record<string, string> = {};
    for (const s of seeds.sections ?? ['key_features', 'learning_benefits', 'why_parents_love', 'safety', 'faqs']) {
      draft[s] = '';
    }
    setContentDraft(draft);
    setSuccess(`Template “${t.name}” applied — attributes will load from its attribute set.`);
    setStep('basic');
  };

  const createProduct = useMutation({
    mutationFn: async () => {
      const res = await plmApi.createDraftProduct({
        name,
        categoryId,
        brandId,
        basePrice: Number(basePrice),
        compareAtPrice: compareAt ? Number(compareAt) : undefined,
        hsnCode: hsn || undefined,
        gstRate: Number(gst) || 18,
        shortDescription: shortDesc,
        description,
        isFeatured: featured,
        isActive: false,
      });
      return res.data as { id: string };
    },
    onSuccess: async (p) => {
      if (templateId) {
        const t = templatesQ.data?.find((x) => x.id === templateId);
        await pimApi.upsertExtension(p.id, {
          productTypeId: t?.productTypeId ?? null,
          attributeSetId: t?.attributeSetId ?? null,
          shortName: shortName || null,
        });
      }
      setSuccess('Draft created');
      router.replace(`/products/${p.id}`);
    },
    onError: (e) => setError(msg(e, 'Could not create product')),
  });

  const saveBasic = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      await plmApi.upsertDraft(productId, 'basic', {
        name,
        categoryId,
        brandId,
        basePrice: Number(basePrice),
        compareAtPrice: compareAt ? Number(compareAt) : undefined,
        hsnCode: hsn || undefined,
        gstRate: Number(gst) || 18,
        shortDescription: shortDesc,
        description,
        isFeatured: featured,
      });
      await pimApi.upsertExtension(productId, { shortName: shortName || null });
    },
    onSuccess: async () => {
      setSuccess('Basic saved');
      setError(null);
      await qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) });
      await qc.invalidateQueries({ queryKey: ['pim', 'intelligence', productId] });
    },
    onError: (e) => setError(msg(e, 'Could not save basic')),
  });

  const saveAttributes = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      const fields = formQ.data?.groups.flatMap((g) => g.fields) ?? [];
      for (const f of fields) {
        const raw = attrValues[f.attributeId];
        if (raw === undefined) continue;
        const payload: Record<string, unknown> = { locale: 'en' };
        if (f.dataType === 'boolean') payload.valueBoolean = Boolean(raw);
        else if (f.dataType === 'number') payload.valueNumber = String(raw);
        else if (f.dataType === 'multiselect' || f.dataType === 'json') payload.valueJson = raw;
        else payload.valueText = String(raw ?? '');
        await pimApi.saveAttributeValue(productId, f.attributeId, payload);
      }
    },
    onSuccess: () => {
      setSuccess('Attributes saved');
      setError(null);
    },
    onError: (e) => setError(msg(e, 'Could not save attributes')),
  });

  const saveSeo = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      await plmApi.upsertDraft(productId, 'seo', { metaTitle, metaDescription });
      await pimApi.upsertSeo(productId, { metaTitle, metaDescription, focusKeyword: focusKeyword || null });
    },
    onSuccess: () => {
      setSuccess('SEO saved');
      setError(null);
    },
    onError: (e) => setError(msg(e, 'Could not save SEO')),
  });

  const saveCompliance = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      await pimApi.upsertCompliance(productId, compliance);
    },
    onSuccess: () => setSuccess('Compliance saved'),
    onError: (e) => setError(msg(e, 'Could not save compliance')),
  });

  const saveGifting = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      await pimApi.upsertGifting(productId, {
        occasions: giftOccasions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        giftWrap: true,
        giftMessage: true,
        genderNeutral: true,
      });
    },
    onSuccess: () => setSuccess('Gifting saved'),
    onError: (e) => setError(msg(e, 'Could not save gifting')),
  });

  const saveContent = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      for (const [section, text] of Object.entries(contentDraft)) {
        const items =
          section === 'faqs'
            ? text
                .split('\n')
                .filter(Boolean)
                .map((line) => {
                  const [q, a] = line.split('|');
                  return { question: (q ?? '').trim(), answer: (a ?? '').trim() };
                })
            : text
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
        await pimApi.upsertContent(productId, section, { items, generatedByAi: false });
      }
    },
    onSuccess: () => setSuccess('Content saved'),
    onError: (e) => setError(msg(e, 'Could not save content')),
  });

  const submitApproval = useMutation({
    mutationFn: () => plmApi.submitApproval(productId!),
    onSuccess: () => setSuccess('Submitted for approval'),
    onError: (e) => setError(msg(e, 'Submit failed — check Product Health / catalog rules')),
  });
  const approveProduct = useMutation({
    mutationFn: () => plmApi.approve(productId!),
    onSuccess: () => setSuccess('Approved'),
    onError: (e) => setError(msg(e, 'Approve failed — quality gates not met')),
  });
  const publishProduct = useMutation({
    mutationFn: () => plmApi.publish(productId!),
    onSuccess: () => setSuccess('Published'),
    onError: (e) => setError(msg(e, 'Publish blocked — fix Product Health issues first')),
  });

  const onAiAction = async (actionId: string) => {
    if (!productId) {
      setError('Create the product draft first');
      return;
    }
    setAiBusy(true);
    setError(null);
    try {
      if (actionId === 'seo' || actionId === 'improve_seo') {
        const [result] = await generateSeoForProducts([productId]);
        if (!result?.ok) {
          setError(result?.message ?? 'AI SEO failed');
          return;
        }
        if (result.metaTitle) setMetaTitle(result.metaTitle);
        if (result.metaDescription) setMetaDescription(result.metaDescription);
        setSuccess('AI SEO drafted — review and Save SEO');
        setStep('seo');
      } else {
        setSuccess(`AI action “${actionId}” queued — full writer lands in Phase 2`);
      }
    } catch (e) {
      setError(msg(e, 'AI action failed'));
    } finally {
      setAiBusy(false);
    }
  };

  const status = productQ.data?.status ?? 'draft';
  const overall = healthQ.data?.overallScore ?? previewMetaQ.data?.completenessPercent ?? 0;

  if (productQ.isError) return <ErrorState onRetry={() => productQ.refetch()} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link href="/products">Back to Products</Link>
        </Button>
        {productId ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{status}</Badge>
            <Badge variant="outline">{overall}% complete</Badge>
          </div>
        ) : null}
      </div>

      <PageHeader
        title={props.mode === 'create' ? 'Create product' : 'Edit product'}
        description="Configuration-driven wizard — fields come from Templates, Types, Attribute Sets, and Catalog Rules."
      />

      {error ? (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      ) : null}
      {success ? (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <Tabs value={step} onValueChange={(v) => setStep(v as WizardStepId)}>
            <TabsList className="mb-4 flex h-auto flex-wrap gap-1">
              {WIZARD_STEPS.map((s) => (
                <TabsTrigger key={s} value={s} disabled={s !== 'template' && s !== 'basic' && !productId}>
                  {WIZARD_STEP_LABELS[s]}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* TEMPLATE */}
            <TabsContent value="template">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Choose template</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(templatesQ.data ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyTemplate(t)}
                      className={`rounded-lg border p-4 text-left transition-colors hover:border-primary/50 ${
                        templateId === t.id ? 'border-primary bg-muted/40' : ''
                      }`}
                    >
                      <p className="font-medium">{t.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{t.code}</p>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="rounded-lg border border-dashed p-4 text-left text-sm text-muted-foreground"
                    onClick={() => setStep('basic')}
                  >
                    Skip — start blank
                  </button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* BASIC */}
            <TabsContent value="basic">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Basic information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Product name *</label>
                      <Input value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Short name</label>
                      <Input value={shortName} onChange={(e) => setShortName(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Category *</label>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                      >
                        <option value="">Select…</option>
                        {(categoriesQ.data ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Brand *</label>
                      <div className="flex gap-2">
                        <select
                          className="flex h-10 w-full rounded-md border px-3 text-sm"
                          value={brandId}
                          onChange={(e) => setBrandId(e.target.value)}
                        >
                          <option value="">Select…</option>
                          {(brandsQ.data ?? []).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <Button type="button" variant="outline" onClick={() => setBrandDialogOpen(true)}>
                          +
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Base price (₹) *</label>
                      <Input type="number" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Compare at (₹)</label>
                      <Input type="number" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">HSN</label>
                      <Input value={hsn} onChange={(e) => setHsn(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">GST %</label>
                      <Input type="number" value={gst} onChange={(e) => setGst(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Short description</label>
                    <textarea
                      className="min-h-[60px] w-full rounded-md border px-3 py-2 text-sm"
                      value={shortDesc}
                      onChange={(e) => setShortDesc(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Description</label>
                    <textarea
                      className="min-h-[120px] w-full rounded-md border px-3 py-2 text-sm"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
                    Featured
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {!productId ? (
                      <Button
                        disabled={!name || !categoryId || !brandId || !basePrice || createProduct.isPending}
                        onClick={() => createProduct.mutate()}
                      >
                        Create draft
                      </Button>
                    ) : (
                      <>
                        <Button disabled={saveBasic.isPending} onClick={() => saveBasic.mutate()}>
                          Save
                        </Button>
                        <Button variant="outline" onClick={() => setStep('media')}>
                          Continue
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* MEDIA — keep simple; DAM roles expand later */}
            <TabsContent value="media">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Media</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Upload gallery images. Roles (thumbnail / lifestyle / hover / certificate) expand via Catalog media
                    API — no hardcoded toy imagery rules.
                  </p>
                  {productQ.data?.images?.length ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {productQ.data.images.map((img) => (
                        <div key={img.url} className="aspect-square overflow-hidden rounded border">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.url} alt={img.alt ?? ''} className="h-full w-full object-cover" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No images yet.</p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={async () => {
                        if (!productId) return;
                        const input = document.createElement('input');
                        input.type = 'file';
                        input.accept = 'image/*';
                        input.multiple = true;
                        input.onchange = async () => {
                          const files = Array.from(input.files ?? []);
                          if (!files.length) return;
                          try {
                            const uploaded: Array<{ url: string; alt?: string }> = [];
                            for (const file of files) {
                              const up = await mediaApi.upload(file);
                              const asset = up.data as { publicUrl?: string; url?: string; id?: string };
                              const url = asset.publicUrl ?? asset.url;
                              if (url) uploaded.push({ url, alt: file.name.replace(/\.[^.]+$/, '') });
                            }
                            const existing = (productQ.data?.images ?? []).map((i) => ({ url: i.url, alt: i.alt }));
                            await plmApi.setImages(productId, [...existing, ...uploaded]);
                            await productQ.refetch();
                            setSuccess('Images uploaded');
                          } catch (e) {
                            setError(msg(e, 'Upload failed'));
                          }
                        };
                        input.click();
                      }}
                    >
                      Upload images
                    </Button>
                    <Button variant="outline" onClick={() => setStep('attributes')}>
                      Continue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ATTRIBUTES — fully dynamic */}
            <TabsContent value="attributes">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Attributes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Rendered from attribute sets + catalog rules for this category/brand. No hardcoded fields.
                  </p>
                  <DynamicAttributeForm
                    groups={formQ.data?.groups ?? []}
                    values={attrValues}
                    onChange={(id, value) => setAttrValues((prev) => ({ ...prev, [id]: value }))}
                  />
                  <div className="flex gap-2">
                    <Button disabled={!productId || saveAttributes.isPending} onClick={() => saveAttributes.mutate()}>
                      Save attributes
                    </Button>
                    <Button variant="outline" onClick={() => setStep('variants')}>
                      Continue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* VARIANTS preview */}
            <TabsContent value="variants">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Variants</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Variant axes come from attribute set `variantAxis` flags. Matrix generation uses the existing PLM
                    options API — preview combinations below.
                  </p>
                  <ul className="divide-y rounded-md border">
                    {(productQ.data?.variants ?? []).map((v) => (
                      <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                        <div>
                          <p className="font-medium">{v.sku}</p>
                          <p className="text-xs text-muted-foreground">
                            {Object.entries(v.attributes ?? {})
                              .map(([k, val]) => `${k}: ${val}`)
                              .join(' · ') || 'Default'}
                          </p>
                        </div>
                        <div className="text-right text-xs">
                          <p>₹{v.price}</p>
                          <p className="text-muted-foreground">Stock {v.stockQty ?? 0}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Button variant="outline" onClick={() => setStep('pricing')}>
                    Continue to pricing
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* PRICING */}
            <TabsContent value="pricing">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Pricing</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Per-variant MRP / sell / cost — edit in legacy pricing grid for now.</p>
                  {(productQ.data?.variants ?? []).map((v) => (
                    <div key={v.id} className="grid grid-cols-4 gap-2 text-sm">
                      <span className="font-mono text-xs">{v.sku}</span>
                      <span>₹{v.price}</span>
                      <span className="text-muted-foreground">MRP {v.mrp ?? '—'}</span>
                      <span className="text-muted-foreground">Cost {v.costPrice ?? '—'}</span>
                    </div>
                  ))}
                  <Button
                    onClick={async () => {
                      if (!productId || !productQ.data?.variants?.length) return;
                      try {
                        await pricingApi.bulkVariantPricing(
                          productQ.data.variants.map((v) => ({
                            variantId: v.id,
                            price: v.price,
                            compareAtPrice: v.compareAtPrice ?? null,
                            mrp: v.mrp ?? null,
                            costPrice: v.costPrice ?? null,
                          })),
                        );
                        setSuccess('Pricing synced');
                      } catch (e) {
                        setError(msg(e, 'Pricing save failed'));
                      }
                    }}
                  >
                    Save pricing
                  </Button>
                  <Button variant="outline" onClick={() => setStep('inventory')}>
                    Continue
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* INVENTORY */}
            <TabsContent value="inventory">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Inventory</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(productQ.data?.variants ?? []).map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-mono text-xs">{v.sku}</span>
                      <Input
                        className="w-28"
                        type="number"
                        defaultValue={String(v.stockQty ?? 0)}
                        onBlur={async (e) => {
                          const desired = Number(e.target.value);
                          if (!Number.isFinite(desired)) return;
                          try {
                            let current = Number(v.stockQty ?? 0);
                            try {
                              const inv = await inventoryApi.get(v.id);
                              current = Number((inv.data as { quantity?: number })?.quantity ?? current);
                            } catch {
                              /* new row */
                            }
                            const change = Math.trunc(desired - current);
                            if (change !== 0) await inventoryApi.adjust(v.id, change, 'manual_adjustment', 'Wizard');
                            setSuccess('Stock updated');
                            await productQ.refetch();
                          } catch (err) {
                            setError(msg(err, 'Stock update failed'));
                          }
                        }}
                      />
                    </div>
                  ))}
                  <Button variant="outline" onClick={() => setStep('content')}>
                    Continue
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* CONTENT */}
            <TabsContent value="content">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Structured content</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Sections come from template content seeds / catalog rules. One line per bullet; FAQs as
                    `question|answer`.
                  </p>
                  {Object.keys(contentDraft).length === 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setContentDraft({
                          key_features: '',
                          learning_benefits: '',
                          why_parents_love: '',
                          safety: '',
                          faqs: '',
                        })
                      }
                    >
                      Load default sections
                    </Button>
                  ) : null}
                  {Object.entries(contentDraft).map(([section, text]) => (
                    <div key={section} className="space-y-1">
                      <label className="text-xs font-medium capitalize">{section.replace(/_/g, ' ')}</label>
                      <textarea
                        className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                        value={text}
                        onChange={(e) => setContentDraft((p) => ({ ...p, [section]: e.target.value }))}
                      />
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Button disabled={saveContent.isPending} onClick={() => saveContent.mutate()}>
                      Save content
                    </Button>
                    <Button variant="outline" onClick={() => setStep('specifications')}>
                      Continue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* SPECS */}
            <TabsContent value="specifications">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Specifications</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Specs are freeform key/value rows (`product_specifications`). Use Attributes for typed filterable
                    fields; use Specs for display-only rows. Full set-driven spec editor expands next.
                  </p>
                  <Button className="mt-3" variant="outline" onClick={() => setStep('compliance')}>
                    Continue
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* COMPLIANCE */}
            <TabsContent value="compliance">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Compliance</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-2">
                  {['manufacturer', 'importer', 'packer', 'customerCare', 'bisNumber', 'licenseNumber', 'safetyWarning', 'warranty'].map(
                    (key) => (
                      <div key={key} className="space-y-1">
                        <label className="text-xs font-medium capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                        <Input
                          value={compliance[key] ?? ''}
                          onChange={(e) => setCompliance((p) => ({ ...p, [key]: e.target.value }))}
                        />
                      </div>
                    ),
                  )}
                  <div className="col-span-full flex gap-2">
                    <Button disabled={saveCompliance.isPending} onClick={() => saveCompliance.mutate()}>
                      Save compliance
                    </Button>
                    <Button variant="outline" onClick={() => setStep('gifting')}>
                      Continue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* GIFTING */}
            <TabsContent value="gifting">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Gifting & trust</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Occasions (comma-separated)</label>
                    <Input
                      value={giftOccasions}
                      onChange={(e) => setGiftOccasions(e.target.value)}
                      placeholder="birthday, rakhi, christmas"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">Trust badges (Genuine, BIS, Returns…) auto-compute from compliance.</p>
                  <div className="flex gap-2">
                    <Button disabled={saveGifting.isPending} onClick={() => saveGifting.mutate()}>
                      Save gifting
                    </Button>
                    <Button variant="outline" onClick={() => setStep('seo')}>
                      Continue
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* SEO */}
            <TabsContent value="seo">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">SEO</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-md border bg-muted/30 p-4">
                    <p className="text-xs text-muted-foreground">Google preview</p>
                    <p className="mt-1 text-base text-blue-800">{metaTitle || name || 'Title'}</p>
                    <p className="text-xs text-emerald-700">khilona.com/products/…</p>
                    <p className="mt-1 text-sm text-muted-foreground">{metaDescription || 'Meta description…'}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Meta title ({metaTitle.length}/60)</label>
                    <Input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} maxLength={255} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Meta description ({metaDescription.length}/160)</label>
                    <textarea
                      className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                      maxLength={500}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Focus keyword</label>
                    <Input value={focusKeyword} onChange={(e) => setFocusKeyword(e.target.value)} />
                  </div>
                  <div className="flex gap-2">
                    <Button disabled={saveSeo.isPending} onClick={() => saveSeo.mutate()}>
                      Save SEO
                    </Button>
                    <Button variant="outline" onClick={() => setStep('preview')}>
                      Continue to preview
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* PREVIEW */}
            <TabsContent value="preview">
              {productId ? (
                <div className="space-y-4">
                  <ProductPreviewStep productId={productId} viewport={viewport} onViewportChange={setViewport} />
                  <Button onClick={() => setStep('approval')}>Continue to approval</Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Create a draft first.</p>
              )}
            </TabsContent>

            {/* APPROVAL */}
            <TabsContent value="approval">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Approval & publish</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Flow: Preview → Submit → Approve → Publish. Health panel shows why completeness is incomplete.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={submitApproval.isPending} onClick={() => submitApproval.mutate()}>
                      Submit for approval
                    </Button>
                    <Button variant="outline" disabled={approveProduct.isPending} onClick={() => approveProduct.mutate()}>
                      Approve
                    </Button>
                    <Button variant="outline" disabled={publishProduct.isPending} onClick={() => publishProduct.mutate()}>
                      Publish
                    </Button>
                    {productId ? (
                      <Button variant="ghost" asChild>
                        <Link href={`/products/${productId}/preview`}>Open preview page</Link>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Persistent health rail */}
        <aside className="hidden xl:block">
          <div className="sticky top-20">
            <ProductHealthPanel
              status={status}
              health={healthQ.data}
              conversion={previewMetaQ.data?.conversionReadiness}
            />
          </div>
        </aside>
      </div>

      <AiAssistantDrawer step={step} onAction={onAiAction} busy={aiBusy} />
      <BrandCreateDialog
        open={brandDialogOpen}
        onOpenChange={setBrandDialogOpen}
        onCreated={(b) => {
          setBrandId(b.id);
          void brandsQ.refetch();
        }}
      />
    </>
  );
}
