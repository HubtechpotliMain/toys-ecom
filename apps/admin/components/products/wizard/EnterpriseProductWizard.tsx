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
import { aiApi, brandsApi, categoriesApi, collectionsApi, inventoryApi, mediaApi, pimApi, plmApi, pricingApi, productsApi, warehouseApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import type { DynamicFormSchema, ProductIntelligence, ProductPreviewResponse, ProductTemplate } from '@repo/types';
import { WIZARD_STEP_LABELS, WIZARD_STEPS, type WizardStepId } from './wizard-config';
import { ProductHealthPanel } from './ProductHealthPanel';
import { AiAssistantDrawer } from './AiAssistantDrawer';
import { DynamicAttributeForm } from './DynamicAttributeForm';
import { ProductPreviewStep } from './ProductPreviewStep';
import { SpecificationsStep, type SpecRow } from './SpecificationsStep';
import { RelationshipsPanel } from './RelationshipsPanel';
import { PublishChecklist, type PublishCheck } from './PublishChecklist';
import { SkuConflictCard, type SkuConflictInfo } from './SkuConflictCard';
import { COUNTRY_OPTIONS, toCountryCode } from '@/lib/countries';
import { ApiError } from '@/lib/api-client';

const MEDIA_ROLES = [
  'thumbnail',
  'gallery',
  'lifestyle',
  'hover',
  'packaging',
  'video',
  '360',
  'manual_pdf',
  'certificate',
] as const;

const DEFAULT_CONTENT_SECTIONS = [
  'key_features',
  'why_parents_love',
  'learning_benefits',
  'skills',
  'safety',
  'care',
  'box_contents',
  'faqs',
] as const;

type MediaRow = {
  id?: string;
  assetId: string;
  role: string;
  url?: string;
  sortOrder: number;
  variantId?: string | null;
};

type VariantPricingRow = {
  id: string;
  sku: string;
  price: string;
  compareAtPrice?: string | null;
  mrp?: string | null;
  costPrice?: string | null;
  weightGrams?: number | null;
  lengthCm?: string | null;
  widthCm?: string | null;
  heightCm?: string | null;
  barcode?: string | null;
  mpn?: string | null;
  stockQty?: number;
  lowStockThreshold?: number | null;
};

type ScheduleDraft = { price: string; startsAt: string; endsAt: string };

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
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [productTypeId, setProductTypeId] = useState('');
  const [familyId, setFamilyId] = useState('');
  const [visibility, setVisibility] = useState('catalog_search');
  const [searchKeywords, setSearchKeywords] = useState('');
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
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [robots, setRobots] = useState('index,follow');
  const [twitterCard, setTwitterCard] = useState('summary_large_image');

  // Specs / media / variants
  const [specRows, setSpecRows] = useState<SpecRow[]>([]);
  const [mediaRows, setMediaRows] = useState<MediaRow[]>([]);
  const [variantPricing, setVariantPricing] = useState<VariantPricingRow[]>([]);
  const [scheduleDraft, setScheduleDraft] = useState<Record<string, ScheduleDraft>>({});
  const [productOptions, setProductOptions] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [defaultVariantSku, setDefaultVariantSku] = useState('');
  const [defaultBarcode, setDefaultBarcode] = useState('');
  const [defaultMpn, setDefaultMpn] = useState('');
  const [ageWarning, setAgeWarning] = useState('');
  const [returnPolicyText, setReturnPolicyText] = useState('');

  // Compliance / gifting (generic keys — values freeform)
  const [compliance, setCompliance] = useState<Record<string, string>>({});
  const [giftOccasions, setGiftOccasions] = useState('');
  const [skuConflict, setSkuConflict] = useState<SkuConflictInfo | null>(null);
  const [cooOther, setCooOther] = useState(false);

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

  const productTypesQ = useQuery({
    queryKey: ['pim', 'product-types'],
    queryFn: async () => {
      const res = await pimApi.productTypes();
      return (res.data ?? []) as Array<{ id: string; name: string; code: string }>;
    },
  });

  const familiesQ = useQuery({
    queryKey: ['pim', 'families'],
    queryFn: async () => {
      const res = await pimApi.families();
      return (res.data ?? []) as Array<{ id: string; name: string; code: string }>;
    },
  });

  const collectionsQ = useQuery({
    queryKey: ['collections', 'wizard'],
    queryFn: async () => {
      const res = await collectionsApi.list({ limit: 200 });
      return (res.data ?? []) as Array<{ id: string; name: string }>;
    },
  });

  const subcategoriesQ = useQuery({
    enabled: !!categoryId,
    queryKey: ['categories', categoryId, 'subcategories'],
    queryFn: async () => {
      const res = await categoriesApi.get(categoryId);
      const detail = res.data as { subcategories?: Array<{ id: string; name: string }> };
      return detail?.subcategories ?? [];
    },
  });

  const productQ = useQuery({
    enabled: !!productId,
    queryKey: productId ? queryKeys.products.detail(productId) : ['products', 'none'],
    queryFn: async () => {
      const res = await productsApi.get(productId!);
      const raw = res.data as
        | {
            product?: {
              id: string;
              slug: string;
              status?: string;
              general: {
                name: string;
                shortDescription?: string | null;
                description?: string | null;
                category: { id: string };
                subcategory?: { id: string } | null;
                brand?: { id: string } | null;
                collectionIds?: string[];
                productTypeId?: string | null;
                familyId?: string | null;
              };
              pricing: { sellingPrice: string; compareAtPrice?: string | null };
              variants: Array<{
                id: string;
                sku: string;
                price: string;
                compareAtPrice?: string | null;
                mrp?: string | null;
                costPrice?: string | null;
                stockQty?: number;
                barcode?: string | null;
                mpn?: string | null;
                weightGrams?: number | null;
                isDefault?: boolean;
                attributes?: Record<string, string>;
              }>;
            };
            id?: string;
            name?: string;
            slug?: string;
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
              barcode?: string | null;
              mpn?: string | null;
              weightGrams?: number | null;
              isDefault?: boolean;
              attributes?: Record<string, string>;
            }>;
            images?: Array<{ url: string; alt?: string | null }>;
          }
        | undefined;

      if (raw?.product) {
        const p = raw.product;
        return {
          id: p.id,
          slug: p.slug,
          name: p.general.name,
          status: p.status,
          shortDescription: p.general.shortDescription,
          description: p.general.description,
          category: p.general.category,
          subcategory: p.general.subcategory,
          brand: p.general.brand,
          collectionIds: p.general.collectionIds ?? [],
          productTypeId: p.general.productTypeId,
          familyId: p.general.familyId,
          basePrice: p.pricing.sellingPrice,
          compareAtPrice: p.pricing.compareAtPrice,
          variants: p.variants,
          images: [] as Array<{ url: string; alt?: string | null }>,
        };
      }

      return {
        id: raw?.id ?? productId!,
        slug: raw?.slug ?? '',
        name: raw?.name ?? '',
        status: raw?.status,
        shortDescription: raw?.shortDescription,
        description: raw?.description,
        category: raw?.category,
        brand: raw?.brand,
        basePrice: raw?.basePrice,
        compareAtPrice: raw?.compareAtPrice,
        hsnCode: raw?.hsnCode,
        gstRate: raw?.gstRate,
        isFeatured: raw?.isFeatured,
        metaTitle: raw?.metaTitle,
        metaDescription: raw?.metaDescription,
        variants: raw?.variants ?? [],
        images: raw?.images ?? [],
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

  const warehouseQ = useQuery({
    queryKey: ['warehouses', 'default'],
    queryFn: async () => {
      const res = await warehouseApi.list();
      const rows = (res.data ?? []) as Array<{ id: string; name: string; isDefault?: boolean }>;
      return rows.find((w) => w.isDefault) ?? rows[0] ?? null;
    },
  });

  useEffect(() => {
    const p = productQ.data;
    if (!p) return;
    setName(p.name ?? '');
    setSlug(p.slug ?? '');
    setShortDesc(p.shortDescription ?? '');
    setDescription(p.description ?? '');
    setCategoryId(p.category?.id ?? '');
    setSubcategoryId((p as { subcategory?: { id: string } }).subcategory?.id ?? '');
    setCollectionIds((p as { collectionIds?: string[] }).collectionIds ?? []);
    setProductTypeId((p as { productTypeId?: string | null }).productTypeId ?? '');
    setFamilyId((p as { familyId?: string | null }).familyId ?? '');
    setBrandId(p.brand?.id ?? '');
    setBasePrice(p.basePrice ?? '');
    setCompareAt(p.compareAtPrice ?? '');
    setHsn((p as { hsnCode?: string | null }).hsnCode ?? '');
    setGst((p as { gstRate?: string | null }).gstRate ?? '18');
    setFeatured(Boolean((p as { isFeatured?: boolean }).isFeatured));
    setMetaTitle((p as { metaTitle?: string | null }).metaTitle ?? '');
    setMetaDescription((p as { metaDescription?: string | null }).metaDescription ?? '');
    const variants = p.variants ?? [];
    void (async () => {
      const rows: VariantPricingRow[] = await Promise.all(
        variants.map(async (raw) => {
          const v = raw as {
            id: string;
            sku: string;
            price?: string;
            pricing?: { sellingPrice: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null };
            compareAtPrice?: string | null;
            mrp?: string | null;
            costPrice?: string | null;
            weightGrams?: number | null;
            barcode?: string | null;
            mpn?: string | null;
            stockQty?: number;
            inventory?: { quantity?: number; lowStockThreshold?: number };
            dimensions?: { lengthCm?: string | null; widthCm?: string | null; heightCm?: string | null };
            isDefault?: boolean;
          };
          let stockQty = v.inventory?.quantity ?? v.stockQty;
          let lowStockThreshold = v.inventory?.lowStockThreshold ?? null;
          try {
            const inv = await inventoryApi.get(v.id);
            const invData = inv.data as { quantity?: number; lowStockThreshold?: number };
            stockQty = invData.quantity ?? stockQty;
            lowStockThreshold = invData.lowStockThreshold ?? lowStockThreshold;
          } catch {
            /* no inventory row yet */
          }
          return {
            id: v.id,
            sku: v.sku,
            price: v.pricing?.sellingPrice ?? v.price ?? '0',
            compareAtPrice: v.pricing?.compareAtPrice ?? v.compareAtPrice ?? null,
            mrp: v.pricing?.mrp ?? v.mrp ?? null,
            costPrice: v.pricing?.costPrice ?? v.costPrice ?? null,
            weightGrams: v.weightGrams ?? null,
            lengthCm: v.dimensions?.lengthCm ?? null,
            widthCm: v.dimensions?.widthCm ?? null,
            heightCm: v.dimensions?.heightCm ?? null,
            barcode: v.barcode ?? null,
            mpn: v.mpn ?? null,
            stockQty,
            lowStockThreshold,
          };
        }),
      );
      setVariantPricing(rows);
      const def = variants.find((v) => (v as { isDefault?: boolean }).isDefault) ?? variants[0];
      if (def) {
        const d = def as { sku?: string; barcode?: string | null; mpn?: string | null };
        setDefaultVariantSku(d.sku ?? '');
        setDefaultBarcode(d.barcode ?? '');
        setDefaultMpn(d.mpn ?? '');
      }
    })();
  }, [productQ.data]);

  useEffect(() => {
    if (!productId) return;
    void pimApi.seo(productId).then((res) => {
      const s = res.data as {
        focusKeyword?: string | null;
        metaTitle?: string | null;
        metaDescription?: string | null;
        canonicalUrl?: string | null;
        ogTitle?: string | null;
        ogDescription?: string | null;
        robots?: string | null;
        twitterCard?: string | null;
      } | null;
      if (s?.focusKeyword) setFocusKeyword(s.focusKeyword);
      if (s?.metaTitle) setMetaTitle(s.metaTitle);
      if (s?.metaDescription) setMetaDescription(s.metaDescription);
      if (s?.canonicalUrl) setCanonicalUrl(s.canonicalUrl);
      if (s?.ogTitle) setOgTitle(s.ogTitle);
      if (s?.ogDescription) setOgDescription(s.ogDescription);
      if (s?.robots) setRobots(s.robots);
      if (s?.twitterCard) setTwitterCard(s.twitterCard);
    });
    void pimApi.extension(productId).then((res) => {
      const e = res.data as { shortName?: string | null; visibility?: string | null; productTypeId?: string | null; familyId?: string | null } | null;
      if (e?.shortName) setShortName(e.shortName);
      if (e?.visibility) setVisibility(e.visibility);
      if (e?.productTypeId) setProductTypeId(e.productTypeId);
      if (e?.familyId) setFamilyId(e.familyId);
    });
    void pimApi.searchMeta(productId).then((res) => {
      const m = res.data as { keywords?: string[] } | null;
      if (m?.keywords?.length) setSearchKeywords(m.keywords.join(', '));
    });
    void pimApi.specifications(productId).then((res) => {
      const rows = (res.data ?? []) as Array<{
        key?: string;
        value?: string;
        specKey?: string;
        specValue?: string;
        specGroup?: string | null;
        group?: string | null;
        sortOrder?: number | null;
      }>;
      setSpecRows(
        rows.map((r, i) => ({
          key: r.key ?? r.specKey ?? '',
          value: r.value ?? r.specValue ?? '',
          group: r.group ?? r.specGroup ?? undefined,
          sortOrder: r.sortOrder ?? i,
        })),
      );
    });
    void pimApi.media(productId).then((res) => {
      const rows = (res.data ?? []) as MediaRow[];
      setMediaRows(rows.map((r, i) => ({ ...r, sortOrder: r.sortOrder ?? i })));
    });
    void pimApi.content(productId).then((res) => {
      const rows = (res.data ?? []) as Array<{ section: string; items: unknown }>;
      if (!rows.length) return;
      const draft: Record<string, string> = {};
      for (const row of rows) {
        if (row.section === 'faqs') {
          const items = Array.isArray(row.items) ? row.items : [];
          draft.faqs = items
            .map((item) => {
              const o = item as { question?: string; answer?: string };
              return `${o.question ?? ''}|${o.answer ?? ''}`;
            })
            .join('\n');
        } else {
          const items = Array.isArray(row.items) ? row.items : [];
          draft[row.section] = items
            .map((item) => {
              if (typeof item === 'string') return item;
              const o = item as { title?: string; text?: string; description?: string };
              return o.title ?? o.text ?? o.description ?? '';
            })
            .filter(Boolean)
            .join('\n');
        }
      }
      setContentDraft((prev) => ({ ...DEFAULT_CONTENT_SECTIONS.reduce<Record<string, string>>((acc, s) => ({ ...acc, [s]: prev[s] ?? '' }), {}), ...draft }));
    });
    void pimApi.compliance(productId).then((res) => {
      const c = res.data as Record<string, string | null | undefined> & { extra?: Record<string, unknown> } | null;
      if (!c) return;
      const coo = c.countryOfOrigin ?? '';
      setCompliance({
        manufacturer: c.manufacturer ?? '',
        importer: c.importer ?? '',
        packer: c.packer ?? '',
        customerCare: c.customerCare ?? '',
        bisNumber: c.bisNumber ?? '',
        licenseNumber: c.licenseNumber ?? '',
        safetyWarning: c.safetyWarning ?? '',
        warranty: c.warranty ?? '',
        countryOfOrigin: coo,
      });
      setCooOther(Boolean(coo) && !COUNTRY_OPTIONS.some((opt) => opt.code === coo));
      setReturnPolicyText(c.returnPolicy ?? '');
      const aw = c.extra?.ageWarning;
      if (typeof aw === 'string') setAgeWarning(aw);
    });
    void plmApi.listOptions(productId).then((res) => {
      setProductOptions((res.data ?? []) as Array<{ id: string; name: string; code: string }>);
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
    for (const s of seeds.sections ?? DEFAULT_CONTENT_SECTIONS) {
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
      setSkuConflict(null);
      await plmApi.upsertDraft(productId, 'basic', {
        name,
        slug: slug || undefined,
        categoryId,
        subcategoryId: subcategoryId || undefined,
        brandId,
        basePrice: Number(basePrice),
        compareAtPrice: compareAt ? Number(compareAt) : undefined,
        hsnCode: hsn || undefined,
        gstRate: Number(gst) || 18,
        shortDescription: shortDesc,
        description,
        isFeatured: featured,
      });
      await pimApi.upsertExtension(productId, {
        shortName: shortName || null,
        productTypeId: productTypeId || null,
        familyId: familyId || null,
        visibility,
      });
      if (slug) await productsApi.update(productId, { slug });
      const def = variantPricing[0];
      if (def) {
        await productsApi.updateVariant(productId, def.id, {
          sku: defaultVariantSku || def.sku,
          barcode: defaultBarcode || null,
          mpn: defaultMpn || null,
        });
      }
      const keywords = searchKeywords
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (keywords.length) {
        await pimApi.upsertSearchMeta(productId, { keywords });
      }
      await pimApi.setCollections(productId, collectionIds);
    },
    onSuccess: async () => {
      setSuccess('Basic saved');
      setError(null);
      setSkuConflict(null);
      await qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) });
      await qc.invalidateQueries({ queryKey: ['pim', 'intelligence', productId] });
    },
    onError: (e) => {
      if (e instanceof ApiError && (e.code === 'SKU_CONFLICT' || e.code === 'BARCODE_CONFLICT')) {
        const meta = e.meta ?? {};
        setSkuConflict({
          sku: String(meta.sku ?? defaultVariantSku),
          softDeletedProductId: (meta.softDeletedProductId as string | null | undefined) ?? null,
          softDeletedProductName: (meta.softDeletedProductName as string | null | undefined) ?? null,
        });
        setError(e.message || 'SKU already exists.');
        return;
      }
      setError(msg(e, 'Could not save basic'));
    },
  });

  const restoreConflictProduct = useMutation({
    mutationFn: async () => {
      if (!skuConflict?.softDeletedProductId) throw new Error('Nothing to restore');
      await plmApi.restore(skuConflict.softDeletedProductId);
      return skuConflict.softDeletedProductId;
    },
    onSuccess: (id) => {
      setSuccess('Previous product restored — opening it');
      setSkuConflict(null);
      router.push(`/products/${id}`);
    },
    onError: (e) => setError(msg(e, 'Could not restore product')),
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
      await plmApi.upsertDraft(productId, 'seo', { metaTitle, metaDescription, canonicalUrl });
      await pimApi.upsertSeo(productId, {
        metaTitle,
        metaDescription,
        focusKeyword: focusKeyword || null,
        canonicalUrl: canonicalUrl || null,
        ogTitle: ogTitle || null,
        ogDescription: ogDescription || null,
        robots: robots || null,
        twitterCard: twitterCard || null,
      });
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
      const coo = toCountryCode(compliance.countryOfOrigin);
      if (compliance.countryOfOrigin && !coo) {
        throw new Error('Country of origin must be a valid country (stored as ISO code, e.g. IN)');
      }
      await pimApi.upsertCompliance(productId, {
        ...compliance,
        countryOfOrigin: coo || null,
        returnPolicy: returnPolicyText || null,
        extra: ageWarning ? { ageWarning } : {},
      });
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

  const saveSpecs = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      await pimApi.replaceSpecifications(productId, {
        rows: specRows
          .filter((r) => (r.key ?? '').trim())
          .map((r, i) => ({
            key: (r.key ?? '').trim(),
            value: r.value ?? '',
            sortOrder: r.sortOrder ?? i,
            group: r.group?.trim() || null,
          })),
      });
    },
    onSuccess: () => {
      setSuccess('Specifications saved');
      setError(null);
    },
    onError: (e) => setError(msg(e, 'Could not save specifications')),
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
      if (actionId === 'generate_complete') {
        const res = await aiApi.generateCompleteProduct({ productId });
        const written = (res.data as { written?: string[] })?.written ?? [];
        await qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId) });
        await qc.invalidateQueries({ queryKey: ['pim', 'intelligence', productId] });
        setSuccess(
          written.length
            ? `AI drafted ${written.length} sections — review before publishing`
            : 'AI complete product draft ready — review content, SEO, and specs',
        );
        setStep('content');
      } else if (actionId === 'alt_text') {
        const imagesRes = await productsApi.listImages(productId);
        const imageList = (imagesRes.data ?? []) as Array<{ id: string; url: string; alt?: string | null }>;
        if (!imageList.length) {
          setError('Upload product images first');
          return;
        }
        const productName = productQ.data?.name ?? name;
        const productSlug = productQ.data?.slug ?? slug;
        const updated = [...imageList];
        let generated = 0;
        for (let i = 0; i < imageList.length; i++) {
          const img = imageList[i]!;
          const altRes = await aiApi.imageProductAlt({
            imageId: img.id,
            productName,
            productSlug,
            imageIndex: i + 1,
            imageRole: i === 0 ? 'thumbnail' : 'gallery',
            imageUrl: img.url,
          });
          const alt = (altRes.data as { alt?: string })?.alt;
          if (alt) {
            const idx = updated.findIndex((row) => row.id === img.id);
            if (idx >= 0) updated[idx] = { id: img.id, url: img.url, alt };
            generated += 1;
          }
        }
        await plmApi.setImages(
          productId,
          updated.map((i) => ({ url: i.url, alt: i.alt ?? null })),
        );
        await productQ.refetch();
        setSuccess(`Unique alt text generated for ${generated}/${imageList.length} image(s) — review in Media`);
        setStep('media');
      } else if (actionId === 'seo' || actionId === 'improve_seo') {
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
        // Route section-specific AI actions through Generate Complete Product
        const res = await aiApi.generateCompleteProduct({ productId });
        const written = (res.data as { written?: string[] })?.written ?? [];
        await qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId) });
        await qc.invalidateQueries({ queryKey: ['pim', 'intelligence', productId] });
        setSuccess(
          written.length
            ? `AI drafted sections (via complete product) — review “${actionId}” before publishing`
            : `AI ran for “${actionId}” — review content and SEO drafts`,
        );
        setStep('content');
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
                      <label className="text-xs font-medium">Slug</label>
                      <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="product-url-slug" />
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
                      <label className="text-xs font-medium">Subcategory</label>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={subcategoryId}
                        onChange={(e) => setSubcategoryId(e.target.value)}
                        disabled={!categoryId}
                      >
                        <option value="">None</option>
                        {(subcategoriesQ.data ?? []).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Product type</label>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={productTypeId}
                        onChange={(e) => setProductTypeId(e.target.value)}
                      >
                        <option value="">Select…</option>
                        {(productTypesQ.data ?? []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Family</label>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={familyId}
                        onChange={(e) => setFamilyId(e.target.value)}
                      >
                        <option value="">None</option>
                        {(familiesQ.data ?? []).map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Visibility</label>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value)}
                      >
                        <option value="catalog_search">Catalog + search</option>
                        <option value="catalog">Catalog only</option>
                        <option value="search">Search only</option>
                        <option value="hidden">Hidden</option>
                      </select>
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <label className="text-xs font-medium">Collections</label>
                      <select
                        className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                        multiple
                        value={collectionIds}
                        onChange={(e) =>
                          setCollectionIds(Array.from(e.target.selectedOptions, (o) => o.value))
                        }
                      >
                        {(collectionsQ.data ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-muted-foreground">Hold Ctrl/Cmd to select multiple. Assign in Collections admin if needed.</p>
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
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Default SKU</label>
                      <Input value={defaultVariantSku} onChange={(e) => setDefaultVariantSku(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Barcode / GTIN</label>
                      <Input value={defaultBarcode} onChange={(e) => setDefaultBarcode(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">MPN</label>
                      <Input value={defaultMpn} onChange={(e) => setDefaultMpn(e.target.value)} />
                    </div>
                    {skuConflict ? (
                      <div className="md:col-span-2">
                        <SkuConflictCard
                          conflict={skuConflict}
                          restorePending={restoreConflictProduct.isPending}
                          onRestore={() => restoreConflictProduct.mutate()}
                          onUseNewSku={() => {
                            setSkuConflict(null);
                            setDefaultVariantSku('');
                            setError(null);
                            setSuccess('Enter a new unique SKU, then Save basic again');
                          }}
                        />
                      </div>
                    ) : null}
                    <div className="space-y-1 md:col-span-2">
                      <label className="text-xs font-medium">Search keywords</label>
                      <Input
                        value={searchKeywords}
                        onChange={(e) => setSearchKeywords(e.target.value)}
                        placeholder="comma-separated synonyms for search"
                      />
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
                    Upload images and assign DAM roles. PIM media API is used when asset IDs are available; gallery URLs
                    fall back to legacy setImages.
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {mediaRows.map((row, i) => (
                      <div key={row.id ?? row.assetId ?? i} className="space-y-2 rounded border p-2">
                        {row.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.url} alt="" className="aspect-square w-full rounded object-cover" />
                        ) : (
                          <div className="flex aspect-square items-center justify-center rounded bg-muted text-xs">No preview</div>
                        )}
                        <select
                          className="w-full rounded border px-2 py-1 text-xs"
                          value={row.role}
                          onChange={(e) =>
                            setMediaRows((prev) =>
                              prev.map((r, idx) => (idx === i ? { ...r, role: e.target.value } : r)),
                            )
                          }
                        >
                          {MEDIA_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            if (!productId || !row.id) return;
                            try {
                              await pimApi.removeMedia(productId, row.id);
                              setMediaRows((prev) => prev.filter((_, idx) => idx !== i));
                              setSuccess('Media removed');
                            } catch (e) {
                              setError(msg(e, 'Remove failed'));
                            }
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                    {(productQ.data?.images ?? []).map((img) => (
                      <div key={img.url} className="aspect-square overflow-hidden rounded border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt ?? ''} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                            const uploaded: MediaRow[] = [];
                            const legacy: Array<{ url: string; alt?: string }> = [];
                            for (const file of files) {
                              const up = await mediaApi.upload(file);
                              const asset = up.data as { publicUrl?: string; url?: string; id?: string };
                              const url = asset.publicUrl ?? asset.url;
                              const assetId = asset.id;
                              if (assetId) {
                                uploaded.push({
                                  assetId,
                                  role: 'gallery',
                                  url,
                                  sortOrder: mediaRows.length + uploaded.length,
                                });
                              } else if (url) {
                                legacy.push({ url, alt: file.name.replace(/\.[^.]+$/, '') });
                              }
                            }
                            if (uploaded.length) {
                              for (const item of uploaded) {
                                await pimApi.addMedia(productId, {
                                  assetId: item.assetId,
                                  role: item.role,
                                  sortOrder: item.sortOrder,
                                });
                              }
                              setMediaRows((prev) => [...prev, ...uploaded]);
                            }
                            if (legacy.length) {
                              const existing = (productQ.data?.images ?? []).map((i) => ({ url: i.url, alt: i.alt }));
                              await plmApi.setImages(productId, [...existing, ...legacy]);
                              await productQ.refetch();
                            }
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
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!mediaRows.length}
                      onClick={async () => {
                        if (!productId) return;
                        try {
                          await pimApi.replaceMedia(productId, {
                            items: mediaRows.map((r, i) => ({
                              assetId: r.assetId,
                              role: r.role,
                              variantId: r.variantId ?? null,
                              sortOrder: r.sortOrder ?? i,
                            })),
                          });
                          setSuccess('Media roles saved');
                        } catch (e) {
                          setError(msg(e, 'Media save failed'));
                        }
                      }}
                    >
                      Save media roles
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
                    Variant axes come from attribute set flags. Define options below, then generate the variant matrix.
                  </p>
                  <ul className="divide-y rounded-md border text-sm">
                    {productOptions.map((o) => (
                      <li key={o.id} className="p-3">
                        <span className="font-medium">{o.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">({o.code})</span>
                      </li>
                    ))}
                    {!productOptions.length ? (
                      <li className="p-3 text-muted-foreground">No options defined yet.</li>
                    ) : null}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!productId}
                      onClick={async () => {
                        if (!productId) return;
                        const code = prompt('Option code (e.g. color)');
                        const name = prompt('Option name (e.g. Color)');
                        if (!code || !name) return;
                        try {
                          await plmApi.upsertOption(productId, { code, name });
                          const res = await plmApi.listOptions(productId);
                          setProductOptions((res.data ?? []) as Array<{ id: string; name: string; code: string }>);
                          setSuccess('Option added');
                        } catch (e) {
                          setError(msg(e, 'Could not add option'));
                        }
                      }}
                    >
                      Add option
                    </Button>
                    <Button
                      type="button"
                      disabled={!productId || !productOptions.length}
                      onClick={async () => {
                        if (!productId) return;
                        try {
                          await plmApi.generateVariants(productId);
                          await productQ.refetch();
                          setSuccess('Variants generated');
                        } catch (e) {
                          setError(msg(e, 'Generate failed'));
                        }
                      }}
                    >
                      Generate variants
                    </Button>
                  </div>
                  <ul className="divide-y rounded-md border">
                    {variantPricing.map((v) => (
                      <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                        <div>
                          <p className="font-medium">{v.sku}</p>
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
                  <p className="text-sm text-muted-foreground">Per-variant MRP / sell / cost — edit and save.</p>
                  {variantPricing.map((v, i) => (
                    <div key={v.id} className="space-y-3 rounded border p-3">
                      <div className="grid gap-2 md:grid-cols-5">
                        <span className="self-center font-mono text-xs">{v.sku}</span>
                        <Input
                          type="number"
                          placeholder="Sell"
                          value={v.price}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) => (idx === i ? { ...row, price: e.target.value } : row)),
                            )
                          }
                        />
                        <Input
                          type="number"
                          placeholder="MRP"
                          value={v.mrp ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) => (idx === i ? { ...row, mrp: e.target.value || null } : row)),
                            )
                          }
                        />
                        <Input
                          type="number"
                          placeholder="Compare at"
                          value={v.compareAtPrice ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i ? { ...row, compareAtPrice: e.target.value || null } : row,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          placeholder="Cost"
                          value={v.costPrice ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i ? { ...row, costPrice: e.target.value || null } : row,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-2 border-t pt-3 md:grid-cols-4">
                        <p className="col-span-full text-xs font-medium text-muted-foreground">Scheduled price</p>
                        <Input
                          type="number"
                          placeholder="Promo price"
                          value={scheduleDraft[v.id]?.price ?? ''}
                          onChange={(e) =>
                            setScheduleDraft((prev) => ({
                              ...prev,
                              [v.id]: { ...(prev[v.id] ?? { price: '', startsAt: '', endsAt: '' }), price: e.target.value },
                            }))
                          }
                        />
                        <Input
                          type="datetime-local"
                          value={scheduleDraft[v.id]?.startsAt ?? ''}
                          onChange={(e) =>
                            setScheduleDraft((prev) => ({
                              ...prev,
                              [v.id]: { ...(prev[v.id] ?? { price: '', startsAt: '', endsAt: '' }), startsAt: e.target.value },
                            }))
                          }
                        />
                        <Input
                          type="datetime-local"
                          placeholder="Ends (optional)"
                          value={scheduleDraft[v.id]?.endsAt ?? ''}
                          onChange={(e) =>
                            setScheduleDraft((prev) => ({
                              ...prev,
                              [v.id]: { ...(prev[v.id] ?? { price: '', startsAt: '', endsAt: '' }), endsAt: e.target.value },
                            }))
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const draft = scheduleDraft[v.id];
                            if (!draft?.price || !draft.startsAt) {
                              setError('Scheduled price requires promo price and start time');
                              return;
                            }
                            try {
                              await pricingApi.createSchedule(v.id, {
                                price: draft.price,
                                startsAt: new Date(draft.startsAt).toISOString(),
                                endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
                              });
                              setSuccess(`Scheduled price saved for ${v.sku}`);
                            } catch (err) {
                              setError(msg(err, 'Schedule save failed'));
                            }
                          }}
                        >
                          Save schedule
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    onClick={async () => {
                      if (!productId || !variantPricing.length) return;
                      try {
                        await pricingApi.bulkVariantPricing(
                          variantPricing.map((v) => ({
                            variantId: v.id,
                            price: v.price,
                            compareAtPrice: v.compareAtPrice ?? null,
                            mrp: v.mrp ?? null,
                            costPrice: v.costPrice ?? null,
                          })),
                        );
                        setSuccess('Pricing saved');
                        await productQ.refetch();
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
                  {warehouseQ.data ? (
                    <p className="text-xs text-muted-foreground">
                      Stock adjusts in default warehouse: <span className="font-medium">{warehouseQ.data.name}</span>
                    </p>
                  ) : null}
                  {/* safetyStock is managed via Inventory module list page; lowStockThreshold editable below */}
                  {variantPricing.map((v, i) => (
                    <div key={v.id} className="space-y-2 rounded border p-3">
                      <span className="font-mono text-xs">{v.sku}</span>
                      <div className="grid gap-2 md:grid-cols-4">
                        <Input
                          className="w-full"
                          type="number"
                          placeholder="Stock qty"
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
                        <Input
                          type="number"
                          placeholder="Low stock threshold"
                          value={v.lowStockThreshold ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i
                                  ? {
                                      ...row,
                                      lowStockThreshold: e.target.value ? Number(e.target.value) : null,
                                    }
                                  : row,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          placeholder="Weight (g)"
                          value={v.weightGrams ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i
                                  ? { ...row, weightGrams: e.target.value ? Number(e.target.value) : null }
                                  : row,
                              ),
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (!productId) return;
                            try {
                              await productsApi.updateVariant(productId, v.id, {
                                weightGrams: v.weightGrams ?? null,
                              });
                              if (v.lowStockThreshold != null) {
                                await inventoryApi.updateSettings(v.id, {
                                  lowStockThreshold: v.lowStockThreshold,
                                });
                              }
                              setSuccess('Inventory settings saved');
                            } catch (err) {
                              setError(msg(err, 'Save failed'));
                            }
                          }}
                        >
                          Save weight & threshold
                        </Button>
                      </div>
                      <div className="grid gap-2 md:grid-cols-4">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Length (cm)"
                          value={v.lengthCm ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i ? { ...row, lengthCm: e.target.value || null } : row,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Width (cm)"
                          value={v.widthCm ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i ? { ...row, widthCm: e.target.value || null } : row,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Height (cm)"
                          value={v.heightCm ?? ''}
                          onChange={(e) =>
                            setVariantPricing((prev) =>
                              prev.map((row, idx) =>
                                idx === i ? { ...row, heightCm: e.target.value || null } : row,
                              ),
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (!productId) return;
                            try {
                              await productsApi.updateVariant(productId, v.id, {
                                lengthCm: v.lengthCm ?? null,
                                widthCm: v.widthCm ?? null,
                                heightCm: v.heightCm ?? null,
                              });
                              setSuccess('Dimensions saved');
                            } catch (err) {
                              setError(msg(err, 'Dimensions save failed'));
                            }
                          }}
                        >
                          Save dimensions
                        </Button>
                      </div>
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
                        setContentDraft(
                          DEFAULT_CONTENT_SECTIONS.reduce<Record<string, string>>((acc, s) => ({ ...acc, [s]: '' }), {}),
                        )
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
                  <SpecificationsStep
                    rows={specRows}
                    onChange={setSpecRows}
                    onSave={() => saveSpecs.mutate()}
                    saving={saveSpecs.isPending}
                    onContinue={() => setStep('compliance')}
                  />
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
                  {[
                    'manufacturer',
                    'importer',
                    'packer',
                    'customerCare',
                    'bisNumber',
                    'licenseNumber',
                    'safetyWarning',
                    'warranty',
                  ].map((key) => (
                    <div key={key} className="space-y-1">
                      <label className="text-xs font-medium capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                      <Input
                        value={compliance[key] ?? ''}
                        onChange={(e) => setCompliance((p) => ({ ...p, [key]: e.target.value }))}
                      />
                    </div>
                  ))}
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Country of origin</label>
                    <select
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={
                        cooOther
                          ? '__other__'
                          : COUNTRY_OPTIONS.some((c) => c.code === (compliance.countryOfOrigin ?? ''))
                            ? compliance.countryOfOrigin
                            : compliance.countryOfOrigin
                              ? '__other__'
                              : ''
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '__other__') {
                          setCooOther(true);
                          setCompliance((p) => ({ ...p, countryOfOrigin: '' }));
                          return;
                        }
                        setCooOther(false);
                        setCompliance((p) => ({ ...p, countryOfOrigin: v }));
                      }}
                    >
                      <option value="">Select country…</option>
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                      <option value="__other__">Other (enter ISO code)</option>
                    </select>
                    {(cooOther ||
                      (compliance.countryOfOrigin &&
                        !COUNTRY_OPTIONS.some((c) => c.code === compliance.countryOfOrigin))) && (
                      <Input
                        className="mt-1"
                        maxLength={2}
                        placeholder="ISO code e.g. FR"
                        value={compliance.countryOfOrigin ?? ''}
                        onChange={(e) =>
                          setCompliance((p) => ({
                            ...p,
                            countryOfOrigin: e.target.value.toUpperCase().slice(0, 2),
                          }))
                        }
                      />
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Employees pick a country name; we store the ISO code (e.g. India → IN).
                    </p>
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium">Return policy</label>
                    <textarea
                      className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                      value={returnPolicyText}
                      onChange={(e) => setReturnPolicyText(e.target.value)}
                      placeholder="One bullet per line for storefront display"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium">Age warning</label>
                    <Input value={ageWarning} onChange={(e) => setAgeWarning(e.target.value)} />
                  </div>
                  {productId ? <RelationshipsPanel productId={productId} /> : null}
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
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Canonical URL</label>
                    <Input value={canonicalUrl} onChange={(e) => setCanonicalUrl(e.target.value)} placeholder="/products/slug" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">OG title</label>
                    <Input value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">OG description</label>
                    <textarea
                      className="min-h-[60px] w-full rounded-md border px-3 py-2 text-sm"
                      value={ogDescription}
                      onChange={(e) => setOgDescription(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Robots</label>
                    <Input value={robots} onChange={(e) => setRobots(e.target.value)} placeholder="index,follow" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Twitter card</label>
                    <select
                      className="flex h-10 w-full rounded-md border px-3 text-sm"
                      value={twitterCard}
                      onChange={(e) => setTwitterCard(e.target.value)}
                    >
                      <option value="summary_large_image">summary_large_image</option>
                      <option value="summary">summary</option>
                    </select>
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
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Approval & publish</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Flow: Preview → Submit → Approve → Publish. Use the checklist before going live.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={submitApproval.isPending} onClick={() => submitApproval.mutate()}>
                        Submit for approval
                      </Button>
                      <Button variant="outline" disabled={approveProduct.isPending} onClick={() => approveProduct.mutate()}>
                        Approve
                      </Button>
                      {productId ? (
                        <Button variant="ghost" asChild>
                          <Link href={`/products/${productId}/preview`}>Open preview page</Link>
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
                <PublishChecklist
                  overallPercent={Math.round(healthQ.data?.overallScore ?? previewMetaQ.data?.conversionReadiness?.score ?? 0)}
                  publishPending={publishProduct.isPending}
                  publishDisabled={!productId}
                  onPublish={() => publishProduct.mutate()}
                  checks={(() => {
                    const imageCount = Math.max(
                      mediaRows.length,
                      Array.isArray((productQ.data as { images?: unknown[] } | undefined)?.images)
                        ? ((productQ.data as { images: unknown[] }).images?.length ?? 0)
                        : 0,
                    );
                    const hasSeo = Boolean((metaTitle ?? '').trim() && (metaDescription ?? '').trim());
                    const hasContent = Object.values(contentDraft).some((v) => String(v ?? '').trim().length > 8);
                    const hasCompliance = Boolean(
                      (compliance.bisNumber || compliance.manufacturer || compliance.countryOfOrigin)?.trim?.() ||
                        compliance.bisNumber ||
                        compliance.manufacturer ||
                        compliance.countryOfOrigin,
                    );
                    const hasSpecs = specRows.some((r) => (r.key ?? '').trim() && (r.value ?? '').trim());
                    const hasVariants = variantPricing.length > 0;
                    const hasInventory = variantPricing.some((v) => (v.stockQty ?? 0) > 0);
                    const checks: PublishCheck[] = [
                      {
                        key: 'images',
                        label: '4 Images',
                        ok: imageCount >= 4,
                        hint: imageCount ? `${imageCount} uploaded` : 'Add gallery photos',
                      },
                      { key: 'seo', label: 'SEO', ok: hasSeo, hint: 'Meta title + description' },
                      { key: 'content', label: 'AI / content sections', ok: hasContent, hint: 'Fill content or Generate Complete' },
                      { key: 'compliance', label: 'Compliance', ok: hasCompliance, hint: 'COO / BIS / manufacturer' },
                      { key: 'variants', label: 'Variants', ok: hasVariants, hint: 'Default variant required' },
                      { key: 'inventory', label: 'Inventory', ok: hasInventory, hint: 'Stock > 0' },
                      { key: 'specs', label: 'Specifications', ok: hasSpecs, hint: 'Add at least one spec row' },
                    ];
                    return checks;
                  })()}
                />
              </div>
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
