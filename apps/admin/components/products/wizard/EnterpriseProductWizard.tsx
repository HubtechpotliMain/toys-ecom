'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { Tabs, TabsContent } from '@repo/ui/tabs';
import { ErrorState } from '@/components/error-state';
import { BrandCreateDialog } from '@/components/products/brand-create-dialog';
import { generateSeoForProducts, SEO_FULL_PACK } from '@/lib/ai-seo-job';
import { aiApi, brandsApi, categoriesApi, collectionsApi, inventoryApi, mediaApi, pimApi, plmApi, pricingApi, productsApi, warehouseApi, ADMIN_CATALOG_LIST_LIMIT } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { claudeApi } from '@/lib/api/claude';
import { claudePackToForm, claudeSuccessMessage, mergeSuggestedSpecs, type ClaudeContentResult } from './wizard-claude-content';
import { normalizeStringArray } from '@/lib/normalize-string-array';
import { queryKeys } from '@/lib/query-keys';import { getQueryClient } from '@/lib/query-client';
import type { DynamicFormSchema, ProductIntelligence, ProductPreviewResponse, ProductTemplate } from '@repo/types';
import {
  REVIEWABLE_AI_ACTIONS,
  WIZARD_STEPS,
  nextStepId,
  prevStepId,
  stepsForMode,
  type WizardStepId,
} from './wizard-config';
import { AiAssistantDrawer } from './AiAssistantDrawer';
import { AiJobStatusStrip } from './AiJobStatusStrip';
import { MediaUploadZone } from './MediaUploadZone';
import { MediaPreviewCell } from './MediaPreviewCell';
import {
  pickDefaultVariant,
  resolveDefaultVariantIdForSkuSave,
  shouldClearSubcategory,
  shouldSeedFormFromServer,
} from './form-hydration';
import {
  SEO_META_DESCRIPTION_MAX,
  SEO_META_TITLE_MAX,
  googleChannelStatus,
  keywordInputFromList,
  parseKeywordInput,
  seoFieldsFromProductView,
  seoPayloadFromFields,
  validateSeoFields,
  type ProductViewSeo,
} from './wizard-seo';
import { giftOccasionsInputFromList, parseGiftOccasionsInput } from './wizard-gifting';
import { VariantMediaAssignment } from './VariantMediaAssignment';
import { DynamicAttributeForm } from './DynamicAttributeForm';
import { ProductPreviewStep } from './ProductPreviewStep';
import { SpecificationsStep, type SpecRow } from './SpecificationsStep';
import { RelationshipsPanel } from './RelationshipsPanel';
import { PublishChecklist, type PublishCheck } from './PublishChecklist';
import { ProductLifecyclePanel } from './ProductLifecyclePanel';
import type { ProductLifecycleGuidance } from '@repo/types';
import { SkuConflictCard, type SkuConflictInfo } from './SkuConflictCard';
import { COUNTRY_OPTIONS, toCountryCode } from '@/lib/countries';
import { ApiError } from '@/lib/api-client';
import { WizardLeftNav, type StepStatus } from './WizardLeftNav';
import { StickyActionBar } from './StickyActionBar';
import { WizardHeader } from './WizardHeader';
import { SummaryHealthRail } from './SummaryHealthRail';
import { ChipMultiSelect } from './ChipMultiSelect';
import { FieldLabel } from './FieldHelp';
import { SectionCard } from './SectionCard';
import { WizardCommandPalette } from './WizardCommandPalette';
import { WizardOnboarding } from './WizardOnboarding';
import { PublishSuccessScreen, ReviewModePanel } from './ReviewModePanel';
import {
  applyIfChanged,
  useAiJob,
  useWizardSaveManager,
  type AiJobRecord,
} from './WizardSaveManager';
import { useRegisterUnsavedWork } from '@/lib/unsaved-work';
import { useAdminShell } from '@/lib/admin-shell-context';
import {
  getWizardFavorites,
  getWizardUiMode,
  hasSeenOnboarding,
  incrementPublishCount,
  markOnboardingSeen,
  setWizardUiMode,
  toggleFavorite,
  type WizardUiMode,
} from './wizard-prefs';
import { VariantBuilder, type VariantBuilderHandle } from './VariantBuilder';
import { DiscoveryStep, type DiscoveryStepHandle } from './DiscoveryStep';
import { Star } from 'lucide-react';
import { cn } from '@repo/ui/utils';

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
  /** MRP shown when this variant has none of its own, i.e. what it inherits. */
  inheritedMrp?: string | null;
  costPrice?: string | null;
  weightGrams?: number | null;
  lengthCm?: string | null;
  widthCm?: string | null;
  heightCm?: string | null;
  barcode?: string | null;
  mpn?: string | null;
  stockQty?: number;
  lowStockThreshold?: number | null;
  isDefault?: boolean;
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

  const searchParams = useSearchParams();
  const requestedStep = searchParams?.get('step') ?? null;
  const [step, setStep] = useState<WizardStepId>(() => {
    if (productId && requestedStep && (WIZARD_STEPS as readonly string[]).includes(requestedStep) && requestedStep !== 'template') {
      return requestedStep as WizardStepId;
    }
    return productId ? 'basic' : 'template';
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [brandDialogOpen, setBrandDialogOpen] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'mobile' | 'tablet'>('desktop');
  const [uiMode, setUiMode] = useState<WizardUiMode>('guided');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [visitedSteps, setVisitedSteps] = useState<Set<WizardStepId>>(() => new Set([productId ? 'basic' : 'template']));
  const [justCompleted, setJustCompleted] = useState<WizardStepId | null>(null);
  const [exitWarn, setExitWarn] = useState<{ message: string; next: WizardStepId } | null>(null);
  const [basicOpen, setBasicOpen] = useState<Set<string>>(() => new Set(['identity']));
  const [favorites, setFavorites] = useState(() => getWizardFavorites());
  const [aiFieldFlags, setAiFieldFlags] = useState<Record<string, 'ai' | 'edited'>>({});
  const [seoBefore, setSeoBefore] = useState<Record<string, string> | null>(null);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const variantBuilderRef = useRef<VariantBuilderHandle>(null);
  const discoveryRef = useRef<DiscoveryStepHandle>(null);
  const runSaveRef = useRef<() => Promise<void>>(async () => undefined);

  const { applyWizardFirstVisitCollapse } = useAdminShell();

  const saveManager = useWizardSaveManager({
    productId,
    queryClient: qc,
    onAutosave: async () => {
      await runSaveRef.current();
    },
  });
  const {
    indicator: saveIndicator,
    dirty,
    lastSavedAt,
    lastError: saveLastError,
    markDirty,
    markFieldDirty,
    markSavedLocal: markSaved,
    run: runSave,
  } = saveManager;

  const productCompleteAi = useAiJob(productId);
  const [syncAiBusy, setSyncAiBusy] = useState(false);
  const aiBusy = productCompleteAi.busy || syncAiBusy;
  const aiJobId = productCompleteAi.jobId;

  useEffect(() => {
    setUiMode(getWizardUiMode());
    if (!hasSeenOnboarding() && props.mode === 'create' && !productId) {
      setShowOnboarding(true);
    }
    applyWizardFirstVisitCollapse();
  }, [props.mode, productId, applyWizardFirstVisitCollapse]);

  const toggleBasicSection = useCallback((key: string) => {
    setBasicOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  useRegisterUnsavedWork('product-wizard', dirty || saveManager.saving || aiBusy);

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
  const [mrp, setMrp] = useState('');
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
  /** Facts staff type for Claude in the AI panel; sent with the request, never saved on their own. */
  const [claudeNotes, setClaudeNotes] = useState('');
  const [mediaRows, setMediaRows] = useState<MediaRow[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [focusVariantMediaId, setFocusVariantMediaId] = useState<string | null>(null);
  const [variantPricing, setVariantPricing] = useState<VariantPricingRow[]>([]);
  const [scheduleDraft, setScheduleDraft] = useState<Record<string, ScheduleDraft>>({});
  /** Variant that owns the Basic-step Default SKU / barcode / MPN fields. */
  const [defaultVariantId, setDefaultVariantId] = useState<string | null>(null);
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

  /**
   * Client-side guard for the two commercial fields Postgres constrains
   * (chk_products_base_price). The API refuses these too; failing here keeps
   * the round trip out of the autosave loop.
   */
  const validateCommercialFields = () => {
    const sell = Number(basePrice);
    if (!Number.isFinite(sell)) throw new Error('Selling price must be a number.');
    if (sell < 0) throw new Error('Selling price cannot be negative.');
    if (compareAt) {
      const mrp = Number(compareAt);
      if (!Number.isFinite(mrp)) throw new Error('MRP must be a number.');
      if (mrp < 0) throw new Error('MRP cannot be negative.');
      if (mrp > 0 && mrp < sell) throw new Error('MRP cannot be lower than the selling price.');
    }
    const gstValue = Number(gst);
    if (gst && (!Number.isFinite(gstValue) || gstValue < 0 || gstValue > 100)) {
      throw new Error('GST rate must be between 0 and 100.');
    }
  };

  const loadMediaRows = useCallback(async (pid: string) => {
    setMediaLoading(true);
    try {
      const res = await pimApi.media(pid);
      const rows = (res.data ?? []) as MediaRow[];
      setMediaRows(rows.map((r, i) => ({ ...r, sortOrder: r.sortOrder ?? i })));
    } catch (e) {
      setError(msg(e, 'Could not load product media'));
    } finally {
      setMediaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (step !== 'media' || !productId) return;
    try {
      const focusId = sessionStorage.getItem('wizard:focusVariantMedia');
      if (focusId) {
        setFocusVariantMediaId(focusId);
        sessionStorage.removeItem('wizard:focusVariantMedia');
      }
    } catch {
      /* ignore */
    }
    void loadMediaRows(productId);
  }, [step, productId, loadMediaRows]);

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
      const res = await collectionsApi.list({ limit: ADMIN_CATALOG_LIST_LIMIT });
      // collectionsApi.list already normalizes to an array; never treat errors as data
      // (apiClient throws ApiError on HTTP 4xx/5xx).
      return res.data ?? [];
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

  // Drop a subcategory that no longer belongs to the chosen category. Runs
  // only once the new list has actually loaded, so switching category never
  // wipes a selection the user is in the middle of making.
  useEffect(() => {
    if (!subcategoryId) return;
    const options = subcategoriesQ.data;
    if (!options) return;
    if (!shouldClearSubcategory(options, subcategoryId)) return;
    setSubcategoryId('');
  }, [subcategoriesQ.data, subcategoryId]);

  const productQ = useQuery({
    enabled: !!productId,
    // A long-lived editing form must not re-pull server state just because the
    // window regained focus — on Windows a native <select> popup does exactly
    // that every time it closes.
    refetchOnWindowFocus: false,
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
                flags?: { featured?: boolean };
              };
              pricing: {
                sellingPrice: string;
                compareAtPrice?: string | null;
                mrp?: string | null;
                gstRate?: string | null;
                hsnCode?: string | null;
              };
              seo?: ProductViewSeo | null;
              searchMeta?: { keywords?: string[] } | null;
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
          collectionIds: normalizeStringArray(p.general.collectionIds),
          productTypeId: p.general.productTypeId,
          familyId: p.general.familyId,
          basePrice: p.pricing.sellingPrice,
          // `mrp` is the canonical MRP; `compareAtPrice` is the legacy column
          // it falls back to. Seeding this field from compareAtPrice alone is
          // why an MRP saved on the Pricing step came back blank on the
          // Details step — and why saving Details then wrote that blank back.
          compareAtPrice: p.pricing.mrp ?? p.pricing.compareAtPrice,
          // Carried through so the hydration effect below does not reset GST to
          // the '18' default and blank the HSN code on every refetch — which the
          // next Details save would then persist.
          gstRate: p.pricing.gstRate ?? null,
          hsnCode: p.pricing.hsnCode ?? null,
          isFeatured: p.general.flags?.featured ?? false,
          // SEO lives under product.seo in the assembled view, not at the
          // top level — mapping it here is what stops the hydration effect
          // resetting the meta title to "" on every refetch.
          metaTitle: p.seo?.metaTitle ?? null,
          metaDescription: p.seo?.metaDescription ?? null,
          seo: p.seo ?? null,
          searchKeywords: normalizeStringArray(p.searchMeta?.keywords),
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
        seo: null as ProductViewSeo | null,
        searchKeywords: [] as string[],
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

  // Single source of truth for "what do I click next?" — computed server-side
  // by the same quality/validation/threshold/RBAC rules the publish endpoint
  // enforces. Refreshed after every save and lifecycle mutation.
  const lifecycleQ = useQuery({
    enabled: !!productId,
    queryKey: ['plm', 'lifecycle', productId],
    queryFn: async () => (await plmApi.lifecycle(productId!)).data as ProductLifecycleGuidance,
    refetchOnWindowFocus: false,
  });
  const lifecycle = lifecycleQ.data ?? null;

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

  const aiHealthQ = useQuery({
    queryKey: ['ai', 'health'],
    queryFn: async () => {
      const res = await aiApi.health();
      return res.data as {
        hasLiveProvider?: boolean;
        geminiConfigured?: boolean;
        openaiConfigured?: boolean;
        queueEnabled?: boolean;
        executionMode?: string;
      };
    },
    staleTime: 60_000,
    retry: 1,
  });

  const aiProviderReady = aiHealthQ.data?.hasLiveProvider !== false;

  // The wizard form owns its fields once it has been seeded. This effect used
  // to run on every `productQ.data` identity change — which includes any
  // refetch (autosave invalidation, and `refetchOnWindowFocus`, which fires
  // when a native <select> popup returns focus to the window). That silently
  // overwrote whatever the user had just picked with the last-persisted
  // server value, which is why Subcategory (and any other field touched right
  // before a refetch settled) appeared to need a second selection to "stick".
  // Seed once per product id instead; a genuine reload uses `hydratedFor`.
  const hydratedFor = useRef<string | null>(null);
  // Read through a ref so the effect does not need `dirty` as a dependency
  // (which would re-run it the instant the form goes clean again).
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty || saveManager.saving;

  useEffect(() => {
    const p = productQ.data;
    if (!p) return;
    // Explicit refetches (after variant CRUD, AI completion, …) still refresh
    // the form — but only while there is nothing unsaved to lose.
    if (
      !shouldSeedFormFromServer({
        hydratedProductId: hydratedFor.current,
        serverProductId: p.id,
        hasUnsavedEdits: dirtyRef.current,
      })
    ) {
      return;
    }
    hydratedFor.current = p.id;
    setName(p.name ?? '');
    setSlug(p.slug ?? '');
    setShortDesc(p.shortDescription ?? '');
    setDescription(p.description ?? '');
    setCategoryId(p.category?.id ?? '');
    setSubcategoryId((p as { subcategory?: { id: string } }).subcategory?.id ?? '');
    setCollectionIds(normalizeStringArray((p as { collectionIds?: unknown }).collectionIds));
    setProductTypeId((p as { productTypeId?: string | null }).productTypeId ?? '');
    setFamilyId((p as { familyId?: string | null }).familyId ?? '');
    setBrandId(p.brand?.id ?? '');
    setBasePrice(p.basePrice ?? '');
    setCompareAt(p.compareAtPrice ?? '');
    setHsn((p as { hsnCode?: string | null }).hsnCode ?? '');
    setGst((p as { gstRate?: string | null }).gstRate ?? '18');
    setFeatured(Boolean((p as { isFeatured?: boolean }).isFeatured));
    // SEO + search keywords: one source of truth (the assembled product view),
    // seeded together with the rest of the form. The legacy flat shape only
    // carries metaTitle/metaDescription, so fall back to those.
    const seoSeed = seoFieldsFromProductView(
      p.seo ?? { metaTitle: p.metaTitle ?? null, metaDescription: p.metaDescription ?? null },
    );
    setMetaTitle(seoSeed.metaTitle);
    setMetaDescription(seoSeed.metaDescription);
    setFocusKeyword(seoSeed.focusKeyword);
    setCanonicalUrl(seoSeed.canonicalUrl);
    setOgTitle(seoSeed.ogTitle);
    setOgDescription(seoSeed.ogDescription);
    setRobots(seoSeed.robots);
    setTwitterCard(seoSeed.twitterCard);
    setSearchKeywords(keywordInputFromList((p as { searchKeywords?: unknown }).searchKeywords));
    const variants = p.variants ?? [];
    void (async () => {
      const rows: VariantPricingRow[] = await Promise.all(
        variants.map(async (raw) => {
          const v = raw as {
            id: string;
            sku: string;
            price?: string;
            pricing?: { sellingPrice: string; compareAtPrice?: string | null; mrp?: string | null; mrpInherited?: boolean; costPrice?: string | null };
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
            // The API resolves `pricing.mrp` and flags whether it was inherited
            // from the product default. An inherited value must stay OUT of the
            // input — binding it there would turn a fallback into stored data
            // the moment anyone opened the page and pressed Save. It is shown
            // as a placeholder instead.
            mrp: v.pricing?.mrpInherited ? null : (v.pricing?.mrp ?? v.mrp ?? null),
            inheritedMrp: v.pricing?.mrpInherited ? (v.pricing?.mrp ?? null) : null,
            costPrice: v.pricing?.costPrice ?? v.costPrice ?? null,
            weightGrams: v.weightGrams ?? null,
            lengthCm: v.dimensions?.lengthCm ?? null,
            widthCm: v.dimensions?.widthCm ?? null,
            heightCm: v.dimensions?.heightCm ?? null,
            barcode: v.barcode ?? null,
            mpn: v.mpn ?? null,
            stockQty,
            lowStockThreshold,
            isDefault: Boolean(v.isDefault),
          };
        }),
      );
      setVariantPricing(rows);
      const def = pickDefaultVariant(
        variants.map((raw) => {
          const v = raw as { id: string; sku?: string; barcode?: string | null; mpn?: string | null; isDefault?: boolean };
          return {
            id: v.id,
            sku: v.sku ?? '',
            barcode: v.barcode ?? null,
            mpn: v.mpn ?? null,
            isDefault: Boolean(v.isDefault),
          };
        }),
      );
      if (def) {
        setDefaultVariantId(def.id);
        setDefaultVariantSku(def.sku ?? '');
        setDefaultBarcode(def.barcode ?? '');
        setDefaultMpn(def.mpn ?? '');
      } else {
        setDefaultVariantId(null);
      }
    })();
  }, [productQ.data]);

  const reloadContentDraft = useCallback(async (id: string) => {
    const res = await pimApi.content(id);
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
    setContentDraft((prev) => ({
      ...DEFAULT_CONTENT_SECTIONS.reduce<Record<string, string>>((acc, s) => ({ ...acc, [s]: prev[s] ?? '' }), {}),
      ...draft,
    }));
  }, []);

  const reloadSeoDraft = useCallback(async (id: string) => {
    const res = await pimApi.seo(id);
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
    if (!s) return;
    if (s.focusKeyword) setFocusKeyword(s.focusKeyword);
    if (s.metaTitle) setMetaTitle(s.metaTitle);
    if (s.metaDescription) setMetaDescription(s.metaDescription);
    if (s.canonicalUrl) setCanonicalUrl(s.canonicalUrl);
    if (s.ogTitle) setOgTitle(s.ogTitle);
    if (s.ogDescription) setOgDescription(s.ogDescription);
    if (s.robots) setRobots(s.robots);
    if (s.twitterCard) setTwitterCard(s.twitterCard);
  }, []);

  const reloadSpecsDraft = useCallback(async (id: string) => {
    const res = await pimApi.specifications(id);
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
  }, []);

  // SEO and search keywords are no longer fetched here: they arrive with the
  // product view and are seeded by the hydration effect above. Two competing
  // sources (this truthy-only fetch vs. the product query) raced on load and
  // whichever settled last won — the product query lacked the SEO mapping, so
  // it usually "won" with an empty title.
  useEffect(() => {
    if (!productId) return;
    void pimApi.extension(productId).then((res) => {
      const e = res.data as { shortName?: string | null; visibility?: string | null; productTypeId?: string | null; familyId?: string | null } | null;
      if (e?.shortName) setShortName(e.shortName);
      if (e?.visibility) setVisibility(e.visibility);
      if (e?.productTypeId) setProductTypeId(e.productTypeId);
      if (e?.familyId) setFamilyId(e.familyId);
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
    void loadMediaRows(productId);
    void reloadContentDraft(productId);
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
    void pimApi.gifting(productId).then((res) => {
      const g = res.data as { occasions?: unknown } | null;
      if (!g) return;
      setGiftOccasions(giftOccasionsInputFromList(g.occasions));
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
  }, [productId, reloadContentDraft]);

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
      validateCommercialFields();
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
      setSuccess((p as { reused?: boolean }).reused ? 'Opened your existing draft with this slug' : 'Draft created');
      router.replace(`/products/${p.id}`);
    },
    onError: (e) => setError(msg(e, 'Could not create product')),
  });

  // Single-flight: a double click, an autosave firing during a manual save, or
  // "Continue" pressed while "Create draft" is still in flight must all await
  // the ONE request instead of issuing a second POST. The API is idempotent on
  // slug for the same admin as a second line of defence; this keeps the UI
  // from ever needing it.
  const createDraftInFlight = useRef<Promise<unknown> | null>(null);
  const createDraftOnce = useCallback(async () => {
    if (createDraftInFlight.current) return createDraftInFlight.current;
    const p = createProduct.mutateAsync().finally(() => {
      createDraftInFlight.current = null;
    });
    createDraftInFlight.current = p;
    return p;
  }, [createProduct]);

  const saveBasic = useMutation({
    mutationFn: async () => {
      if (!productId) throw new Error('Missing product');
      validateCommercialFields();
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
      // PATCH the variant that owns the Basic-step SKU fields — never assume
      // variantPricing[0] is the default (that caused false "SKU already exists").
      const targetId = resolveDefaultVariantIdForSkuSave({
        trackedDefaultId: defaultVariantId,
        variants: variantPricing,
      });
      const target = targetId ? variantPricing.find((v) => v.id === targetId) : null;
      if (target) {
        const nextSku = (defaultVariantSku || target.sku).trim();
        const nextBarcode = defaultBarcode.trim() ? defaultBarcode.trim() : null;
        const nextMpn = defaultMpn.trim() ? defaultMpn.trim() : null;
        const skuChanged = nextSku !== (target.sku ?? '').trim();
        const barcodeChanged = (nextBarcode ?? '') !== (target.barcode ?? '').trim();
        const mpnChanged = (nextMpn ?? '') !== (target.mpn ?? '').trim();
        if (skuChanged || barcodeChanged || mpnChanged) {
          await productsApi.updateVariant(productId, target.id, {
            sku: nextSku,
            barcode: nextBarcode,
            mpn: nextMpn,
          });
        }
      }
      // Always sent — an emptied field must clear the stored list. The old
      // `if (keywords.length)` guard meant "delete the last keyword" never
      // reached the server, so it reappeared after refresh.
      await pimApi.upsertSearchMeta(productId, { keywords: parseKeywordInput(searchKeywords) });
      await pimApi.setCollections(productId, collectionIds);
    },
    onSuccess: async () => {
      setSuccess('Basic saved');
      setError(null);
      setSkuConflict(null);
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
      const fields = { metaTitle, metaDescription, focusKeyword, canonicalUrl, ogTitle, ogDescription, robots, twitterCard };
      // Same rules as the API's UpsertSeoDto — fail here with the field's
      // message rather than after a round-trip. Nothing is truncated.
      const problem = validateSeoFields(fields);
      if (problem) throw new Error(problem);
      const payload = seoPayloadFromFields(fields);
      // product_seo is the source of truth (the storefront and this form read
      // it); the PLM step draft is the audit copy and also mirrors title /
      // description / canonical onto the products row. Both are idempotent, so
      // a retry after a failure between them converges.
      await pimApi.upsertSeo(productId, payload);
      await plmApi.upsertDraft(productId, 'seo', {
        metaTitle: payload.metaTitle,
        metaDescription: payload.metaDescription,
        canonicalUrl: payload.canonicalUrl,
      });
    },
    onSuccess: () => {
      setSuccess('SEO saved');
      setError(null);
      setSeoBefore(null);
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
        occasions: parseGiftOccasionsInput(giftOccasions),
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
    onSuccess: async () => {
      setSuccess('Submitted for approval');
      setError(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) }),
        qc.invalidateQueries({ queryKey: ['plm', 'lifecycle', productId] }),
      ]);
    },
    onError: (e) => setError(msg(e, 'Submit failed — check Product Health / catalog rules')),
  });
  const approveProduct = useMutation({
    mutationFn: () => plmApi.approve(productId!),
    onSuccess: async () => {
      setSuccess('Approved');
      setError(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) }),
        qc.invalidateQueries({ queryKey: ['plm', 'lifecycle', productId] }),
      ]);
    },
    onError: (e) => setError(msg(e, 'Approve failed — quality gates not met')),
  });
  const publishProduct = useMutation({
    mutationFn: async () => {
      const currentAction = lifecycle?.nextAction?.code;
      if (currentAction === 'publish_changes') {
        return plmApi.publishChanges(productId!);
      }
      return plmApi.publish(productId!);
    },
    onSuccess: async () => {
      setSuccess('Published');
      const n = incrementPublishCount();
      if (n >= 5) {
        setUiMode('quick');
      }
      setPublishSuccess(true);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.products.detail(productId!) }),
        qc.invalidateQueries({ queryKey: ['plm', 'lifecycle', productId] }),
      ]);
    },
    onError: async (e) => {
      setError(msg(e, 'Publish blocked — fix the items listed in the Publish panel first'));
      await qc.invalidateQueries({ queryKey: ['plm', 'lifecycle', productId] });
    },
  });

  const finishProductCompleteJob = useCallback(
    async (job: AiJobRecord) => {
      if (!productId) return;
      if (job.status === 'completed') {
        const written =
          (job.result as { written?: string[] })?.written ??
          ((job.result as { output?: { written?: string[] } })?.output?.written ?? []);
        await reloadContentDraft(productId);
        if (written.includes('seo') || written.some((w) => w.startsWith('seo'))) {
          await reloadSeoDraft(productId);
        }
        if (written.includes('specifications')) {
          await reloadSpecsDraft(productId);
        }
        await saveManager.invalidateProductTargets(productId);
        setAiFieldFlags((prev) => {
          const next = { ...prev };
          const contentKeys = written.filter((w) => w.startsWith('content:')).map((w) => w.replace('content:', ''));
          for (const s of contentKeys.length ? contentKeys : DEFAULT_CONTENT_SECTIONS) {
            next[`content:${s}`] = 'ai';
          }
          if (written.includes('seo')) {
            next.metaTitle = 'ai';
            next.metaDescription = 'ai';
            next.focusKeyword = 'ai';
            next.ogTitle = 'ai';
            next.ogDescription = 'ai';
          }
          return next;
        });
        setSuccess(
          written.length
            ? `AI drafted ${written.length} sections — review before publishing`
            : 'AI complete product draft ready — review content, SEO, and specs',
        );
        setStep('content');
      } else if (job.status === 'cancelled') {
        setSuccess('AI generation cancelled');
      } else {
        setError(job.error || 'AI generation failed. Retry');
      }
    },
    [productId, reloadContentDraft, reloadSeoDraft, reloadSpecsDraft, saveManager],
  );

  useEffect(() => {
    productCompleteAi.setOnComplete(finishProductCompleteJob);
    return () => productCompleteAi.setOnComplete(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setOnComplete is stable
  }, [finishProductCompleteJob]);

  // Resume in-flight AI job after refresh / tab return
  useEffect(() => {
    if (!productId) return;
    void productCompleteAi.resume().catch((e) => {
      if ((e as Error)?.name === 'AbortError') return;
      setError(msg(e, 'Could not resume AI job'));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resume once per productId mount
  }, [productId]);

  const onAiAction = async (actionId: string) => {
    if (!productId) {
      setError('Create the product draft first');
      return;
    }
    setError(null);

    if (!REVIEWABLE_AI_ACTIONS.has(actionId)) {
      // The full content job publishes unreviewed text and replaces specifications;
      // it is switched off (see AI_ACTIONS_BY_STEP in wizard-config.ts).
      setError('AI content generation is switched off here because it publishes without review. Use Generate SEO, or the AI drafts review queue.');
      return;
    }

    setSyncAiBusy(true);
    try {
      if (actionId === 'alt_text') {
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
        setSeoBefore({
          metaTitle,
          metaDescription,
          focusKeyword,
          canonicalUrl,
          ogTitle,
          ogDescription,
          robots,
          twitterCard,
        });
        const [result] = await generateSeoForProducts([productId], SEO_FULL_PACK);
        if (!result?.ok) {
          setError(result?.message ?? 'AI SEO failed');
          return;
        }
        if (result.metaTitle) setMetaTitle(result.metaTitle);
        if (result.metaDescription) setMetaDescription(result.metaDescription);
        if (result.focusKeyword) setFocusKeyword(result.focusKeyword);
        if (result.canonicalUrl) setCanonicalUrl(result.canonicalUrl);
        else if (slug) setCanonicalUrl(`/products/${slug}`);
        if (result.ogTitle) setOgTitle(result.ogTitle);
        else if (result.metaTitle) setOgTitle(result.metaTitle);
        if (result.ogDescription) setOgDescription(result.ogDescription);
        else if (result.metaDescription) setOgDescription(result.metaDescription);
        if (result.robots) setRobots(result.robots);
        if (result.twitterCard) setTwitterCard(result.twitterCard);
        setAiFieldFlags((prev) => ({
          ...prev,
          metaTitle: 'ai',
          metaDescription: 'ai',
          focusKeyword: 'ai',
          canonicalUrl: 'ai',
          ogTitle: 'ai',
          ogDescription: 'ai',
          robots: 'ai',
          twitterCard: 'ai',
        }));
        markDirty();
        setSuccess('Full SEO pack generated — review before save');
        setStep('seo');
      } else if (actionId === 'claude_content') {
        // Claude reads the SAVED product, so anything typed on this step has
        // to be stored first or it would write from stale facts.
        const saved = await runSaveForStep();
        if (!saved) {
          setError('Save this step first, then run Claude again.');
          return;
        }
        const res = await claudeApi.generateOne({ productId, writeDrafts: false, staffNotes: claudeNotes.trim() || undefined });
        const result = res.data as ClaudeContentResult | undefined;
        if (!result?.pack) {
          setError('Claude returned no content. Retry');
          return;
        }
        const form = claudePackToForm(result.pack);
        setSeoBefore({ metaTitle, metaDescription, focusKeyword, canonicalUrl, ogTitle, ogDescription, robots, twitterCard });
        if (form.shortDescription) setShortDesc(form.shortDescription);
        if (form.description) setDescription(form.description);
        if (form.metaTitle) {
          setMetaTitle(form.metaTitle);
          setOgTitle(form.metaTitle);
        }
        if (form.metaDescription) {
          setMetaDescription(form.metaDescription);
          setOgDescription(form.metaDescription);
        }
        if (form.focusKeyword) setFocusKeyword(form.focusKeyword);
        if (!canonicalUrl && slug) setCanonicalUrl(`/products/${slug}`);
        setContentDraft((prev) => ({
          ...prev,
          ...(form.keyFeatures ? { key_features: form.keyFeatures } : {}),
          ...(form.faqs ? { faqs: form.faqs } : {}),
          ...form.sections,
        }));
        // Suggested specification rows only fill gaps; rows staff entered are kept as they are.
        const merged = mergeSuggestedSpecs(specRows, result.pack.specifications);
        if (merged.added > 0) setSpecRows(merged.rows as SpecRow[]);
        setAiFieldFlags((prev) => ({ ...prev, metaTitle: 'ai', metaDescription: 'ai', focusKeyword: 'ai', ogTitle: 'ai', ogDescription: 'ai' }));
        markDirty();
        setSuccess(claudeSuccessMessage(result));
      }
    } catch (e) {
      setError(msg(e, 'AI action failed. Retry'));
    } finally {
      setSyncAiBusy(false);
    }
  };

  const status = productQ.data?.status ?? 'draft';
  const stepList = stepsForMode(Boolean(productId));
  // stepIndex / next for header derived at render

  const brandName = brandsQ.data?.find((b) => b.id === brandId)?.name;
  const categoryName = categoriesQ.data?.find((c) => c.id === categoryId)?.name;

  const youSave = useMemo(() => {
    const mrp = Number(compareAt || 0);
    const sell = Number(basePrice || 0);
    if (!mrp || !sell || mrp <= sell) return null;
    const amount = Math.round(mrp - sell);
    const pct = Math.round((amount / mrp) * 100);
    return { amount, pct };
  }, [basePrice, compareAt]);

  const statusOf = useCallback(
    (id: WizardStepId): StepStatus => {
      if (id !== 'template' && id !== 'basic' && !productId) return 'locked';
      if (id === step) return 'current';
      if (visitedSteps.has(id)) return 'done';
      return 'todo';
    },
    [productId, step, visitedSteps],
  );

  const validateStep = useCallback(
    (id: WizardStepId): string | null => {
      if (id === 'basic' && productId) {
        if (!name.trim()) return 'Product name is missing.';
        if (!basePrice.trim()) return 'Selling price is missing.';
      }
      if (id === 'pricing' && productId && variantPricing.some((v) => !String(v.price ?? '').trim())) {
        return 'Selling price missing on a variant.';
      }
      return null;
    },
    [name, basePrice, productId, variantPricing],
  );

  const goToStep = useCallback(
    (next: WizardStepId, opts?: { force?: boolean }) => {
      if (!opts?.force) {
        const warn = validateStep(step);
        if (warn) {
          setExitWarn({ message: warn, next });
          return;
        }
      }
      setJustCompleted(step);
      window.setTimeout(() => setJustCompleted(null), 600);
      setVisitedSteps((prev) => new Set(prev).add(step).add(next));
      setStep(next);
      setExitWarn(null);
    },
    [step, validateStep],
  );

  // Single-flight: the Save button is disabled while saving, but autosave,
  // "Continue" and keyboard shortcuts could still start a second save while
  // one is in flight. Two overlapping saves of the same step send the same
  // data twice at best; at worst the earlier (stale) one lands last. Callers
  // that arrive mid-save await the in-flight one instead.
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const runSaveForStep = useCallback(async (): Promise<boolean> => {
    if (saveInFlight.current) return saveInFlight.current;
    const attempt = (async (): Promise<boolean> => {
      try {
        await runSave(async () => {
          if (!productId) {
            if (step === 'basic' || step === 'template') {
              await createDraftOnce();
              return;
            }
            throw new Error('Create the product draft first');
          }
          if (step === 'basic') await saveBasic.mutateAsync();
          else if (step === 'attributes') await saveAttributes.mutateAsync();
          else if (step === 'seo') await saveSeo.mutateAsync();
          else if (step === 'compliance') await saveCompliance.mutateAsync();
          else if (step === 'gifting') await saveGifting.mutateAsync();
          else if (step === 'specifications') await saveSpecs.mutateAsync();
          else if (step === 'content') await saveContent.mutateAsync();
          else if (step === 'variants') {
            const ok = await variantBuilderRef.current?.applyPending();
            if (ok === false) {
              throw new Error('Could not save variants. Retry');
            }
          } else if (step === 'discovery') {
            const ok = await discoveryRef.current?.save();
            if (ok === false) {
              throw new Error('Could not save discovery memberships. Retry');
            }
          }
        });
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      saveInFlight.current = null;
    });
    saveInFlight.current = attempt;
    return attempt;
  }, [
    productId,
    step,
    runSave,
    createDraftOnce,
    saveBasic,
    saveAttributes,
    saveSeo,
    saveCompliance,
    saveGifting,
    saveSpecs,
    saveContent,
  ]);

  runSaveRef.current = async () => {
    await runSaveForStep();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
      if (meta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void runSaveForStep();
      }
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        void (async () => {
          if (step === 'variants') {
            const ok = await variantBuilderRef.current?.applyPending();
            if (ok === false) return;
          }
          const n = nextStepId(step, Boolean(productId));
          if (n) goToStep(n);
        })();
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        const p = prevStepId(step, Boolean(productId));
        if (p) goToStep(p, { force: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goToStep, productId, runSaveForStep, step]);

  // Claim Ctrl/Cmd+K in the capture phase — before the topbar's global search
  // handler, which skips events already marked handled — so this page opens
  // only its own palette instead of stacking both dialogs. Only the shortcut
  // is claimed; every other wizard key keeps its original timing.
  useEffect(() => {
    const claim = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') e.preventDefault();
    };
    window.addEventListener('keydown', claim, true);
    return () => window.removeEventListener('keydown', claim, true);
  }, []);

  if (productQ.isError) return <ErrorState onRetry={() => productQ.refetch()} />;

  if (publishSuccess && productId) {
    const storefrontBase = (process.env.NEXT_PUBLIC_STOREFRONT_URL ?? process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    const storefrontSlug = productQ.data?.slug ?? slug;
    return (
      <PublishSuccessScreen
        productName={name}
        viewHref={storefrontSlug ? `${storefrontBase}/products/${storefrontSlug}` : `${storefrontBase}/products`}
        editHref={`/products/${productId}`}
        onUploadAnother={() => {
          router.push('/products/new');
        }}
      />
    );
  }

  return (
    <>
      <WizardOnboarding
        open={showOnboarding}
        onStart={() => {
          markOnboardingSeen();
          setWizardUiMode('guided');
          setUiMode('guided');
          setShowOnboarding(false);
        }}
        onSkipQuick={() => {
          markOnboardingSeen();
          setWizardUiMode('quick');
          setUiMode('quick');
          setShowOnboarding(false);
        }}
      />

      <WizardCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        steps={stepList}
        onJumpStep={(id) => goToStep(id, { force: true })}
        brands={brandsQ.data ?? []}
        categories={categoriesQ.data ?? []}
        collections={collectionsQ.data ?? []}
        templates={(templatesQ.data ?? []).map((t) => ({ id: t.id, name: t.name }))}
        onPickBrand={(id) => {
          setBrandId(id);
          markDirty();
          goToStep('basic', { force: true });
        }}
        onPickCategory={(id) => {
          setCategoryId(id);
          markDirty();
          goToStep('basic', { force: true });
        }}
        onPickCollection={(id) => {
          setCollectionIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
          markDirty();
          goToStep('basic', { force: true });
        }}
        onPickTemplate={(id) => {
          const t = templatesQ.data?.find((x) => x.id === id);
          if (t) applyTemplate(t);
        }}
      />

      {error ? (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      ) : null}
      {success ? (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>
      ) : null}

      {exitWarn ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>{exitWarn.message} Save anyway?</span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setExitWarn(null)}>
              Fix
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => goToStep(exitWarn.next, { force: true })}
            >
              Continue
            </Button>
          </div>
        </div>
      ) : null}

      <WizardHeader
        mode={props.mode}
        productName={name || undefined}
        categoryName={categoryName}
        status={status}
        stepIndex={Math.max(1, stepList.indexOf(step) + 1)}
        totalCount={stepList.length}
        currentStep={step}
        nextStep={nextStepId(step, Boolean(productId))}
        uiMode={uiMode}
        onUiModeChange={(m) => {
          setUiMode(m);
          setWizardUiMode(m);
        }}
        lastSavedAt={lastSavedAt}
        autoSaved={saveIndicator === 'saved' && lastSavedAt != null}
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-5">
        <WizardLeftNav
          steps={stepList}
          current={step}
          statusOf={statusOf}
          onSelect={(id) => goToStep(id)}
          quickMode={uiMode === 'quick'}
          justCompleted={justCompleted}
        />

        <div className="min-w-0 flex-1">
          <Tabs value={step} onValueChange={(v) => goToStep(v as WizardStepId)}>
            {/* TEMPLATE */}
            <TabsContent value="template">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Choose a starting point</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    One decision: start from a template or from scratch.
                  </p>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(templatesQ.data ?? [])
                    .slice()
                    .sort((a, b) => {
                      const fa = favorites.templates.includes(a.id) ? 0 : 1;
                      const fb = favorites.templates.includes(b.id) ? 0 : 1;
                      return fa - fb;
                    })
                    .map((t) => (
                      <div key={t.id} className="relative">
                        <button
                          type="button"
                          onClick={() => applyTemplate(t)}
                          className={`w-full rounded-lg border p-4 text-left transition-colors hover:border-primary/50 ${
                            templateId === t.id ? 'border-primary bg-muted/40' : ''
                          }`}
                        >
                          <p className="font-medium">{t.name}</p>
                          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                            {(t as { description?: string }).description || t.code}
                          </p>
                        </button>
                        <button
                          type="button"
                          className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:text-amber-500"
                          aria-label="Favorite template"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFavorites(toggleFavorite('templates', t.id));
                          }}
                        >
                          <Star
                            className={cn(
                              'h-3.5 w-3.5',
                              favorites.templates.includes(t.id) && 'fill-amber-400 text-amber-500',
                            )}
                          />
                        </button>
                      </div>
                    ))}
                  <button
                    type="button"
                    className="rounded-lg border border-dashed p-4 text-left text-sm font-medium hover:border-primary/40"
                    onClick={() => goToStep('basic', { force: true })}
                  >
                    Start from scratch
                  </button>
                  {!(templatesQ.data ?? []).length ? (
                    <a
                      href="/catalog/templates"
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-dashed p-4 text-left text-sm text-primary underline"
                    >
                      Create Template
                    </a>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>

            {/* BASIC */}
            <TabsContent value="basic">
              <div className="space-y-6">
                <SectionCard
                  title="Identity"
                  description="What is this product?"
                  open={basicOpen.has('identity')}
                  onToggle={() => toggleBasicSection('identity')}
                >
                  <div className="space-y-6">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-1.5">
                        <FieldLabel required>Product name</FieldLabel>
                        <Input
                          value={name}
                          onChange={(e) => {
                            markFieldDirty(applyIfChanged(name, e.target.value, setName));
                          }}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <FieldLabel help="Shown in compact lists and carts.">Short name</FieldLabel>
                        <Input
                          value={shortName}
                          onChange={(e) => {
                            setShortName(e.target.value);
                            markDirty();
                          }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel help="URL path. Leave blank to auto-generate from name.">Slug</FieldLabel>
                      <Input
                        value={slug}
                        onChange={(e) => {
                          setSlug(e.target.value);
                          markDirty();
                        }}
                        placeholder="product-url-slug"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel required>Brand</FieldLabel>
                      <div className="flex gap-2">
                        <select
                          className="flex h-10 w-full rounded-md border px-3 text-sm"
                          value={brandId}
                          onChange={(e) => {
                            setBrandId(e.target.value);
                            markDirty();
                          }}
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
                    <div className="space-y-1.5">
                      <FieldLabel>Short description</FieldLabel>
                      <textarea
                        className="min-h-[72px] w-full rounded-md border px-3 py-2 text-sm"
                        value={shortDesc}
                        onChange={(e) => {
                          setShortDesc(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Description</FieldLabel>
                      <textarea
                        className="min-h-[140px] w-full rounded-md border px-3 py-2 text-sm"
                        value={description}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Classification"
                  description="Where does it live in the catalog?"
                  open={basicOpen.has('classification')}
                  onToggle={() => toggleBasicSection('classification')}
                >
                  <div className="space-y-6">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-1.5">
                        <FieldLabel
                          required
                          help="Storefront taxonomy. Collections are separate merchandising rails."
                        >
                          Category
                        </FieldLabel>
                        <div className="flex items-center gap-2">
                          <select
                            className="flex h-10 w-full rounded-md border px-3 text-sm"
                            value={categoryId}
                            onChange={(e) => {
                              setCategoryId(e.target.value);
                              markDirty();
                            }}
                          >
                            <option value="">Select…</option>
                            {(categoriesQ.data ?? [])
                              .slice()
                              .sort((a, b) => {
                                const fa = favorites.categories.includes(a.id) ? 0 : 1;
                                const fb = favorites.categories.includes(b.id) ? 0 : 1;
                                return fa - fb;
                              })
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {favorites.categories.includes(c.id) ? '★ ' : ''}
                                  {c.name}
                                </option>
                              ))}
                          </select>
                          {categoryId ? (
                            <button
                              type="button"
                              className="p-1 text-muted-foreground hover:text-amber-500"
                              aria-label="Favorite category"
                              onClick={() => setFavorites(toggleFavorite('categories', categoryId))}
                            >
                              <Star
                                className={cn(
                                  'h-4 w-4',
                                  favorites.categories.includes(categoryId) && 'fill-amber-400 text-amber-500',
                                )}
                              />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <FieldLabel>Subcategory</FieldLabel>
                        <select
                          className="flex h-10 w-full rounded-md border px-3 text-sm"
                          value={subcategoryId}
                          onChange={(e) => {
                            setSubcategoryId(e.target.value);
                            markDirty();
                          }}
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
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel
                        help="Drives attribute sets and templates — not the same as Category."
                        helpTitle="Product Type"
                      >
                        Product type
                      </FieldLabel>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={productTypeId}
                        onChange={(e) => {
                          setProductTypeId(e.target.value);
                          markDirty();
                        }}
                      >
                        <option value="">Select…</option>
                        {(productTypesQ.data ?? []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      {templateId && productTypeId ? (
                        <p className="text-[11px] text-emerald-700">High confidence · from template</p>
                      ) : productTypeId ? (
                        <p className="text-[11px] text-muted-foreground">Manual selection</p>
                      ) : (
                        <p className="text-[11px] text-amber-700">Suggested: pick a type for attributes</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Family</FieldLabel>
                      <select
                        className="flex h-10 w-full rounded-md border px-3 text-sm"
                        value={familyId}
                        onChange={(e) => {
                          setFamilyId(e.target.value);
                          markDirty();
                        }}
                      >
                        <option value="">None</option>
                        {(familiesQ.data ?? []).map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel help="Merchandising rails (Best Sellers, Gifts). Not a category.">
                        Collections
                      </FieldLabel>
                      <ChipMultiSelect
                        options={(collectionsQ.data ?? []).map((c) => ({ id: c.id, label: c.name }))}
                        value={collectionIds}
                        onChange={(ids) => {
                          setCollectionIds(ids);
                          markDirty();
                        }}
                        suggestedIds={favorites.collections.slice(0, 6)}
                        onCreate={() => setCollectionDialogOpen(true)}
                        createLabel="+ Add Collection"
                      />
                      {collectionsQ.isError ? (
                        <p className="text-xs text-destructive">
                          Unable to load collections — {msg(collectionsQ.error, 'invalid response')}.{' '}
                          <button
                            type="button"
                            className="underline"
                            onClick={() => void collectionsQ.refetch()}
                          >
                            Retry
                          </button>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Commercial"
                  description="Price, tax, and identifiers"
                  open={basicOpen.has('commercial')}
                  onToggle={() => toggleBasicSection('commercial')}
                >
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-1.5">
                      <FieldLabel required>Selling price (₹)</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={basePrice}
                        onChange={(e) => {
                          markFieldDirty(applyIfChanged(basePrice, e.target.value, setBasePrice));
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>MRP / Compare at (₹)</FieldLabel>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={compareAt}
                        onChange={(e) => {
                          setCompareAt(e.target.value);
                          markDirty();
                        }}
                      />
                      {youSave ? (
                        <p className="text-xs font-medium text-emerald-700">
                          You Save ₹{youSave.amount} ({youSave.pct}%)
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel help="Required for GST invoices in India.">HSN</FieldLabel>
                      <Input
                        value={hsn}
                        onChange={(e) => {
                          setHsn(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>GST %</FieldLabel>
                      <Input
                        type="number"
                        value={gst}
                        onChange={(e) => {
                          setGst(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Default SKU</FieldLabel>
                      <Input
                        value={defaultVariantSku}
                        onChange={(e) => {
                          setDefaultVariantSku(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Barcode / GTIN</FieldLabel>
                      <Input
                        value={defaultBarcode}
                        onChange={(e) => {
                          setDefaultBarcode(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>MPN</FieldLabel>
                      <Input
                        value={defaultMpn}
                        onChange={(e) => {
                          setDefaultMpn(e.target.value);
                          markDirty();
                        }}
                      />
                    </div>
                    {skuConflict ? (
                      <div className="lg:col-span-2">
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
                  </div>
                </SectionCard>

                <SectionCard
                  title="Search & visibility"
                  description="How customers discover this product"
                  open={basicOpen.has('search')}
                  onToggle={() => toggleBasicSection('search')}
                >
                  <div className="space-y-6">
                    <div className="space-y-1.5">
                      <FieldLabel>Visibility</FieldLabel>
                      <select
                        className="flex h-10 w-full max-w-md rounded-md border px-3 text-sm"
                        value={visibility}
                        onChange={(e) => {
                          setVisibility(e.target.value);
                          markDirty();
                        }}
                      >
                        <option value="catalog_search">Catalog + search</option>
                        <option value="catalog">Catalog only</option>
                        <option value="search">Search only</option>
                        <option value="hidden">Hidden</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Search keywords</FieldLabel>
                      <Input
                        value={searchKeywords}
                        onChange={(e) => {
                          setSearchKeywords(e.target.value);
                          markDirty();
                        }}
                        placeholder="comma-separated synonyms for search"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => {
                          setFeatured(e.target.checked);
                          markDirty();
                        }}
                      />
                      Featured
                    </label>
                  </div>
                </SectionCard>

                <div className="flex flex-wrap gap-2 pt-2">
                  {!productId ? (
                    <Button
                      disabled={!name || !categoryId || !basePrice || createProduct.isPending}
                      onClick={() => void createDraftOnce().catch(() => undefined)}
                    >
                      {createProduct.isPending ? 'Creating draft…' : 'Create draft'}
                    </Button>
                  ) : (
                    <Button disabled={saveBasic.isPending} onClick={() => saveBasic.mutate()}>
                      Save Product Details
                    </Button>
                  )}
                </div>
              </div>
            </TabsContent>

            {/* MEDIA — keep simple; DAM roles expand later */}
            <TabsContent value="media">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Photos & Videos</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: how should it look?</p>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Upload images and assign DAM roles. PIM media API is used when asset IDs are available; gallery URLs
                    fall back to legacy setImages.
                  </p>
                  {mediaLoading ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="aspect-square animate-pulse rounded bg-muted" />
                      ))}
                    </div>
                  ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {mediaRows.map((row, i) => (
                      <div key={row.id ?? row.assetId ?? i} className="space-y-2 rounded border p-2">
                        <MediaPreviewCell
                          url={row.url}
                          assetId={row.assetId}
                          onRetry={productId ? () => void loadMediaRows(productId) : undefined}
                        />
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
                        <select
                          className="w-full rounded border px-2 py-1 text-xs"
                          value={row.variantId ?? ''}
                          onChange={(e) =>
                            setMediaRows((prev) =>
                              prev.map((r, idx) => (idx === i ? { ...r, variantId: e.target.value || null } : r)),
                            )
                          }
                        >
                          <option value="">General (all variants)</option>
                          {(variantBuilderRef.current as { getVariants?: () => Array<{ id: string; label: string }> })?.getVariants?.().map((v) => (
                            <option key={v.id} value={v.id}>{v.label}</option>
                          )) ?? (productQ.data?.variants ?? []).map((v: { id: string; sku: string; attributes?: Record<string, string> }) => (
                            <option key={v.id} value={v.id}>
                              {Object.values(v.attributes ?? {})
                                .map((x) => String(x ?? '').trim())
                                .filter(Boolean)
                                .join(' / ') || v.sku}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1.5 text-xs"
                            disabled={i === 0}
                            onClick={() =>
                              setMediaRows((prev) => {
                                const next = [...prev];
                                const a = next[i - 1]!; const b = next[i]!;
                                next[i - 1] = b; next[i] = a;
                                return next.map((r, idx) => ({ ...r, sortOrder: idx }));
                              })
                            }
                          >
                            ↑
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1.5 text-xs"
                            disabled={i === mediaRows.length - 1}
                            onClick={() =>
                              setMediaRows((prev) => {
                                const next = [...prev];
                                const a = next[i]!; const b = next[i + 1]!;
                                next[i] = b; next[i + 1] = a;
                                return next.map((r, idx) => ({ ...r, sortOrder: idx }));
                              })
                            }
                          >
                            ↓
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="ml-auto h-6 px-1.5 text-xs text-red-600"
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
                      </div>
                    ))}
                    {(productQ.data?.images ?? []).map((img) => (
                      <div key={img.url} className="aspect-square overflow-hidden rounded border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt ?? ''} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                  )}
                  {productId && (productQ.data?.variants ?? []).length > 0 ? (
                    <VariantMediaAssignment
                      mediaRows={mediaRows}
                      variants={(productQ.data?.variants ?? []) as Array<{
                        id: string;
                        sku: string;
                        attributes?: Record<string, string> | null;
                      }>}
                      focusVariantId={focusVariantMediaId}
                      onChange={setMediaRows}
                    />
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {productId ? (
                      <MediaUploadZone
                        productId={productId}
                        mediaCount={mediaRows.length}
                        legacyImages={productQ.data?.images ?? []}
                        onMediaAdded={(rows) => setMediaRows((prev) => [...prev, ...rows])}
                        onLegacyRefresh={() => void productQ.refetch()}
                        onError={(m) => setError(m)}
                        onSuccess={(m) => setSuccess(m)}
                      />
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!mediaRows.length}
                      onClick={async () => {
                        if (!productId) return;
                        try {
                          const saved = await pimApi.replaceMedia(productId, {
                            items: mediaRows.map((r, i) => ({
                              assetId: r.assetId,
                              role: r.role,
                              variantId: r.variantId ?? null,
                              sortOrder: r.sortOrder ?? i,
                            })),
                          });
                          void saved;
                          await loadMediaRows(productId);
                          setSuccess('Media roles saved');
                        } catch (e) {
                          setError(msg(e, 'Media save failed'));
                        }
                      }}
                    >
                      Save media roles
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ATTRIBUTES — fully dynamic */}
            <TabsContent value="attributes">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Features & Attributes</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: what features define this product?</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(formQ.data?.groups ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-center space-y-3">
                      <p className="text-sm text-muted-foreground">
                        No attribute set assigned for this category / product type yet.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button type="button" variant="outline" asChild>
                          <a href="/catalog/attribute-sets" target="_blank" rel="noreferrer">
                            Assign Existing Attribute Set
                          </a>
                        </Button>
                        <Button type="button" asChild>
                          <a href="/catalog/attribute-sets" target="_blank" rel="noreferrer">
                            Create Attribute Set
                          </a>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <DynamicAttributeForm
                      groups={formQ.data?.groups ?? []}
                      values={attrValues}
                      onChange={(id, value) => {
                        setAttrValues((prev) => ({ ...prev, [id]: value }));
                        markDirty();
                      }}
                    />
                  )}
                  <Button disabled={!productId || saveAttributes.isPending} onClick={() => saveAttributes.mutate()}>
                    Save attributes
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* VARIANTS — lifecycle manager */}
            <TabsContent value="variants">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Product Variants</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Tell us how this product varies — Color, Size, or anything your team sells.
                  </p>
                </CardHeader>
                <CardContent>
                  {!productId ? (
                    <p className="text-sm text-muted-foreground">Save the product draft first, then manage variants here.</p>
                  ) : (
                    <VariantBuilder
                      ref={variantBuilderRef}
                      productId={productId}
                      basePrice={basePrice}
                      onOpenMedia={(variantId) => {
                        try {
                          sessionStorage.setItem('wizard:focusVariantMedia', variantId);
                        } catch {
                          /* ignore */
                        }
                        setStep('media');
                        setSuccess('Open Media — assign an image to this variant when ready');
                      }}
                      onDirtyChange={(d) => {
                        if (d) markDirty();
                      }}
                      onToast={(kind, message) => {
                        if (kind === 'success') {
                          setSuccess(message);
                          setError(null);
                          markSaved();
                        } else {
                          setError(message);
                        }
                        void productQ.refetch();
                      }}
                    />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* PRICING */}
            <TabsContent value="pricing">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Pricing</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Schedules and advanced cost tools. Day-to-day MRP and selling prices live on Product Variants.
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {youSave ? (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                      Customer sees You Save ₹{youSave.amount} ({youSave.pct}%) when MRP &gt; sell.
                    </div>
                  ) : null}
                  <p className="text-sm text-muted-foreground">
                    Each variant has its own selling price and MRP. Leave MRP blank and the variant
                    inherits the product default — shown greyed out in the box.
                  </p>
                  {variantPricing.map((v, i) => (
                    <div key={v.id} className="space-y-3 rounded border p-3">
                      <div className="grid gap-2 md:grid-cols-4">
                        <span className="self-center font-mono text-xs">{v.sku}</span>
                        <div className="space-y-1">
                          <FieldLabel>Selling price (₹)</FieldLabel>
                          <Input
                            type="number"
                            placeholder="Selling price"
                            value={v.price}
                            onChange={(e) =>
                              setVariantPricing((prev) =>
                                prev.map((row, idx) => (idx === i ? { ...row, price: e.target.value } : row)),
                              )
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <FieldLabel>MRP (₹)</FieldLabel>
                          {/* One MRP box per variant. The old screen had "MRP"
                              AND "Compare at" side by side — two inputs for the
                              same crossed-out price, writing two different
                              columns. Whichever one you filled, the other stayed
                              empty and the page looked like it had not saved.
                              MRP is now the only field; `compare_at_price`
                              remains a read-only fallback for older rows. */}
                          <Input
                            type="number"
                            placeholder={
                              v.inheritedMrp ? `${v.inheritedMrp} (product default)` : 'MRP'
                            }
                            value={v.mrp ?? ''}
                            onChange={(e) =>
                              setVariantPricing((prev) =>
                                prev.map((row, idx) => (idx === i ? { ...row, mrp: e.target.value || null } : row)),
                              )
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <FieldLabel>Cost (₹)</FieldLabel>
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
                      </div>
                      {(() => {
                        const sell = Number(v.price || 0);
                        const own = Number(v.mrp || v.compareAtPrice || 0);
                        const mrp = own || Number(v.inheritedMrp || 0);
                        if (!mrp || !sell || mrp <= sell) return null;
                        const amount = Math.round(mrp - sell);
                        const pct = Math.round((amount / mrp) * 100);
                        return (
                          <p className="text-xs font-medium text-emerald-700">
                            Customer sees You Save ₹{amount} ({pct}%)
                            {!own ? ' — inherited from the product default' : ''}
                          </p>
                        );
                      })()}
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
                        // A pricing edit on a live product marks it as having
                        // unpublished changes, so the lifecycle panel has to be
                        // re-read or the Publish Changes button never appears.
                        await Promise.all([
                          productQ.refetch(),
                          qc.invalidateQueries({ queryKey: ['plm', 'lifecycle', productId] }),
                        ]);
                      } catch (e) {
                        setError(msg(e, 'Pricing save failed'));
                      }
                    }}
                  >
                    Save pricing
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* INVENTORY */}
            <TabsContent value="inventory">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Inventory</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: how many do we have?</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Warehouse</p>
                    <p className="mt-1 text-sm font-medium">
                      {warehouseQ.data?.name ?? 'Default warehouse'}
                    </p>
                    <p className="text-xs text-muted-foreground">Stock adjusts here when you edit quantities below.</p>
                  </div>
                  {variantPricing.map((v, i) => (
                    <div key={v.id} className="space-y-2 rounded-lg border border-border p-4 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium">{v.sku}</span>
                        <Badge variant={(v.stockQty ?? 0) > 0 ? 'secondary' : 'outline'}>
                          {(v.stockQty ?? 0) > 0 ? 'In stock' : 'Out of stock'}
                        </Badge>
                      </div>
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
                </CardContent>
              </Card>
            </TabsContent>

            {/* CONTENT */}
            <TabsContent value="content">
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">Content</CardTitle>
                      <p className="text-sm text-muted-foreground">One decision: why should customers buy it?</p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!aiProviderReady && !aiHealthQ.isLoading ? (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      AI provider is not configured or unavailable. Check API keys and provider settings before generating
                      content.
                    </div>
                  ) : null}
                  <AiJobStatusStrip
                    busy={aiBusy}
                    stageLabel={productCompleteAi.stageLabel}
                    stage={productCompleteAi.stage}
                    jobError={
                      productCompleteAi.error ??
                      (productCompleteAi.stage === 'failed' || productCompleteAi.stage === 'stuck' ? error : null)
                    }
                    jobId={aiJobId}
                    onCancel={async () => {
                      await productCompleteAi.cancel();
                      setSuccess('AI generation cancelled');
                    }}
                    onRetry={() => {
                      setError(null);
                      void productCompleteAi.retry().catch((e) => {
                        if ((e as Error)?.name === 'AbortError') return;
                        setError(msg(e, 'AI retry failed'));
                      });
                    }}
                  />
                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    {[
                      { label: 'Key features', ok: Boolean(contentDraft.key_features?.trim()) },
                      { label: 'Why parents love', ok: Boolean(contentDraft.why_parents_love?.trim()) },
                      { label: 'FAQs', ok: Boolean(contentDraft.faqs?.trim()) },
                    ].map((t) => (
                      <div key={t.label} className="rounded border px-2 py-1.5">
                        <span className={t.ok ? 'text-emerald-600' : 'text-amber-600'}>{t.ok ? '✓' : '⚠'}</span>{' '}
                        {t.label}
                      </div>
                    ))}
                  </div>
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
                      <div className="flex items-center gap-1">
                        <label className="text-xs font-medium capitalize">{section.replace(/_/g, ' ')}</label>
                        <AiAttrBadge flag={aiFieldFlags[`content:${section}`]} />
                      </div>
                      <textarea
                        className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                        value={text}
                        onChange={(e) => {
                          setContentDraft((p) => ({ ...p, [section]: e.target.value }));
                          setAiFieldFlags((prev) =>
                            prev[`content:${section}`] === 'ai'
                              ? { ...prev, [`content:${section}`]: 'edited' }
                              : prev,
                          );
                          markDirty();
                        }}
                      />
                    </div>
                  ))}
                  <Button disabled={saveContent.isPending} onClick={() => saveContent.mutate()}>
                    Save content
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* SPECS */}
            <TabsContent value="specifications">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Technical Specifications</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: what are the specs? Group rows like metafields.</p>
                </CardHeader>
                <CardContent>
                  <SpecificationsStep
                    rows={specRows}
                    onChange={(rows) => {
                      setSpecRows(rows);
                      markDirty();
                    }}
                    onSave={() => saveSpecs.mutate()}
                    saving={saveSpecs.isPending}
                    onContinue={() => goToStep('compliance')}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            {/* COMPLIANCE */}
            <TabsContent value="compliance">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Safety & Legal</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: is it compliant?</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge variant={compliance.bisNumber ? 'secondary' : 'outline'}>
                      {compliance.bisNumber ? '✓ BIS' : 'BIS missing'}
                    </Badge>
                    <Badge variant={compliance.countryOfOrigin ? 'secondary' : 'outline'}>
                      {compliance.countryOfOrigin ? '✓ Origin' : 'Origin missing'}
                    </Badge>
                    <Badge variant={compliance.manufacturer ? 'secondary' : 'outline'}>
                      {compliance.manufacturer ? '✓ Manufacturer' : 'Manufacturer missing'}
                    </Badge>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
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
                        onChange={(e) => {
                          setCompliance((p) => ({ ...p, [key]: e.target.value }));
                          markDirty();
                        }}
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
                      onChange={(e) => { setReturnPolicyText(e.target.value); markDirty(); }}
                      placeholder="One bullet per line for storefront display"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium">Age warning</label>
                    <Input value={ageWarning} onChange={(e) => { setAgeWarning(e.target.value); markDirty(); }} />
                  </div>
                  </div>
                  {productId ? <RelationshipsPanel productId={productId} /> : null}
                  <Button disabled={saveCompliance.isPending} onClick={() => saveCompliance.mutate()}>
                    Save compliance
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* GIFTING */}
            <TabsContent value="gifting">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Gift Options</CardTitle>
                  <p className="text-sm text-muted-foreground">One decision: how is it gifted?</p>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Occasions</label>
                    <div className="flex flex-wrap gap-2">
                      {['birthday', 'rakhi', 'diwali', 'christmas', 'anniversary'].map((occ) => {
                        const selected = giftOccasions
                          .split(',')
                          .map((s) => s.trim().toLowerCase())
                          .filter(Boolean)
                          .includes(occ);
                        return (
                          <button
                            key={occ}
                            type="button"
                            className={cn(
                              'rounded-full border px-3 py-1 text-xs capitalize',
                              selected
                                ? 'border-primary bg-primary/10 font-medium'
                                : 'border-border text-muted-foreground hover:bg-muted/60',
                            )}
                            onClick={() => {
                              const cur = giftOccasions
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              const next = selected
                                ? cur.filter((x) => x.toLowerCase() !== occ)
                                : [...cur, occ];
                              setGiftOccasions(next.join(', '));
                              markDirty();
                            }}
                          >
                            {occ}
                          </button>
                        );
                      })}
                    </div>
                    <Input
                      className="mt-2"
                      value={giftOccasions}
                      onChange={(e) => {
                        setGiftOccasions(e.target.value);
                        markDirty();
                      }}
                      placeholder="or type custom occasions, comma-separated"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Trust badges (Genuine, BIS, Returns…) auto-compute from compliance.
                  </p>
                  <Button disabled={saveGifting.isPending} onClick={() => saveGifting.mutate()}>
                    Save gifting
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* SEO */}
            <TabsContent value="seo">
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">Google & Search</CardTitle>
                      <p className="text-sm text-muted-foreground">One decision: how will customers find it?</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!productId || aiBusy}
                      onClick={() => void onAiAction('seo')}
                    >
                      {syncAiBusy ? 'Generating SEO…' : 'Generate All SEO'}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-md border bg-muted/30 p-4">
                    <p className="text-xs text-muted-foreground">Google preview</p>
                    <p className="mt-1 text-base text-blue-800">{metaTitle || name || 'Title'}</p>
                    <p className="text-xs text-emerald-700">khilona.com/products/…</p>
                    <p className="mt-1 text-sm text-muted-foreground">{metaDescription || 'Meta description…'}</p>
                  </div>

                  {seoBefore ? (
                    <div className="rounded-lg border border-border p-3 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Review Panel · before vs after AI
                      </p>
                      {(['metaTitle', 'metaDescription', 'focusKeyword'] as const).map((k) => (
                        <div key={k} className="grid gap-1 text-xs sm:grid-cols-2">
                          <div>
                            <span className="text-muted-foreground">Before · {k}</span>
                            <p className="truncate">{seoBefore[k] || '—'}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">After</span>
                            <p className="truncate font-medium">
                              {k === 'metaTitle'
                                ? metaTitle
                                : k === 'metaDescription'
                                  ? metaDescription
                                  : focusKeyword || '—'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    {(() => {
                      const google = googleChannelStatus({ metaTitle, metaDescription });
                      return [
                        { label: 'Google', ok: google.ok, reason: google.reason },
                        {
                          label: 'Social / OG',
                          ok: Boolean(ogTitle.trim() || metaTitle.trim()),
                          reason: 'needs an OG title or a meta title',
                        },
                        { label: 'Robots', ok: Boolean(robots.trim()), reason: 'robots is empty' },
                      ];
                    })().map((c) => (
                      <div key={c.label} className="rounded border px-2 py-1.5" title={c.ok ? undefined : c.reason ?? undefined}>
                        <span className={c.ok ? 'text-emerald-600' : 'text-amber-600'}>{c.ok ? '✓' : '⚠'}</span>{' '}
                        {c.label} channel
                        {!c.ok && c.reason ? (
                          <span className="block text-[11px] text-muted-foreground">{c.reason}</span>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center">
                      <label className={`text-xs font-medium${metaTitle.length > SEO_META_TITLE_MAX ? ' text-destructive' : ''}`}>
                        Meta title ({metaTitle.length}/{SEO_META_TITLE_MAX})
                      </label>
                      <AiAttrBadge flag={aiFieldFlags.metaTitle} />
                    </div>
                    {/* No maxLength: an over-long value (e.g. AI-generated) stays
                        visible and is refused on save with a message — never
                        clipped silently. */}
                    <Input
                      value={metaTitle}
                      aria-invalid={metaTitle.length > SEO_META_TITLE_MAX || undefined}
                      onChange={(e) => {
                        const next = e.target.value;
                        if (applyIfChanged(metaTitle, next, setMetaTitle)) {
                          setAiFieldFlags((p) => (p.metaTitle === 'ai' ? { ...p, metaTitle: 'edited' } : p));
                          markDirty();
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center">
                      <label
                        className={`text-xs font-medium${metaDescription.length > SEO_META_DESCRIPTION_MAX ? ' text-destructive' : ''}`}
                      >
                        Meta description ({metaDescription.length}/{SEO_META_DESCRIPTION_MAX})
                      </label>
                      <AiAttrBadge flag={aiFieldFlags.metaDescription} />
                    </div>
                    <textarea
                      className="min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                      value={metaDescription}
                      aria-invalid={metaDescription.length > SEO_META_DESCRIPTION_MAX || undefined}
                      onChange={(e) => {
                        setMetaDescription(e.target.value);
                        setAiFieldFlags((p) =>
                          p.metaDescription === 'ai' ? { ...p, metaDescription: 'edited' } : p,
                        );
                        markDirty();
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center">
                      <label className="text-xs font-medium">Focus keyword</label>
                      <AiAttrBadge flag={aiFieldFlags.focusKeyword} />
                    </div>
                    <Input
                      value={focusKeyword}
                      onChange={(e) => {
                        setFocusKeyword(e.target.value);
                        setAiFieldFlags((p) => (p.focusKeyword === 'ai' ? { ...p, focusKeyword: 'edited' } : p));
                        markDirty();
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Canonical URL</label>
                    <Input
                      value={canonicalUrl}
                      onChange={(e) => {
                        setCanonicalUrl(e.target.value);
                        markDirty();
                      }}
                      placeholder="/products/slug"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">OG title</label>
                    <Input
                      value={ogTitle}
                      onChange={(e) => {
                        setOgTitle(e.target.value);
                        markDirty();
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">OG description</label>
                    <textarea
                      className="min-h-[60px] w-full rounded-md border px-3 py-2 text-sm"
                      value={ogDescription}
                      onChange={(e) => {
                        setOgDescription(e.target.value);
                        markDirty();
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Robots</label>
                    <Input
                      value={robots}
                      onChange={(e) => {
                        setRobots(e.target.value);
                        markDirty();
                      }}
                      placeholder="index,follow"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Twitter card</label>
                    <select
                      className="flex h-10 w-full rounded-md border px-3 text-sm"
                      value={twitterCard}
                      onChange={(e) => {
                        setTwitterCard(e.target.value);
                        markDirty();
                      }}
                    >
                      <option value="summary_large_image">summary_large_image</option>
                      <option value="summary">summary</option>
                    </select>
                  </div>
                  <Button disabled={saveSeo.isPending} onClick={() => saveSeo.mutate()}>
                    Save SEO
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* DISCOVERY & MERCHANDISING */}
            <TabsContent value="discovery">
              <DiscoveryStep
                ref={discoveryRef}
                productId={productId}
                basePrice={basePrice}
              />
            </TabsContent>

            {/* CUSTOMER VIEW */}
            <TabsContent value="preview">
              {productId ? (
                <div className="space-y-4">
                  <ProductPreviewStep productId={productId} viewport={viewport} onViewportChange={setViewport} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Create a draft first.</p>
              )}
            </TabsContent>

            {/* REVIEW */}
            <TabsContent value="review">
              <div className="mb-4">
                <ProductLifecyclePanel
                  compact
                  productId={productId}
                  guidance={lifecycle}
                  loading={lifecycleQ.isLoading}
                  error={lifecycleQ.isError ? msg(lifecycleQ.error, 'Could not load') : null}
                  onNavigate={(id) => goToStep(id, { force: true })}
                  onSubmit={() => submitApproval.mutate()}
                  onApprove={() => approveProduct.mutate()}
                  onPublish={() => publishProduct.mutate()}
                  submitPending={submitApproval.isPending}
                  approvePending={approveProduct.isPending}
                  publishPending={publishProduct.isPending}
                />
              </div>
              <ReviewModePanel
                items={[
                  {
                    step: 'basic',
                    label: 'Identity',
                    status: name.trim() && brandId && categoryId ? 'ok' : 'missing',
                    detail: name || undefined,
                  },
                  {
                    step: 'pricing',
                    label: 'Pricing',
                    status: basePrice.trim() || variantPricing.some((v) => String(v.price).trim()) ? 'ok' : 'missing',
                    detail: basePrice ? `₹${basePrice}` : undefined,
                  },
                  {
                    step: 'inventory',
                    label: 'Inventory',
                    status: variantPricing.some((v) => (v.stockQty ?? 0) > 0) ? 'ok' : 'warn',
                    detail: variantPricing.some((v) => (v.stockQty ?? 0) > 0) ? 'In stock' : 'No stock yet',
                  },
                  {
                    step: 'seo',
                    label: 'SEO',
                    status: metaTitle.trim() && metaDescription.trim() ? 'ok' : 'warn',
                  },
                  {
                    step: 'compliance',
                    label: 'Compliance',
                    status:
                      compliance.manufacturer || compliance.countryOfOrigin || compliance.bisNumber
                        ? 'ok'
                        : 'warn',
                    detail: compliance.bisNumber ? 'BIS set' : undefined,
                  },
                  {
                    step: 'content',
                    label: 'Content',
                    status: Object.values(contentDraft).some((v) => String(v ?? '').trim().length > 8)
                      ? 'ok'
                      : 'warn',
                  },
                  {
                    step: 'media',
                    label: 'Photos',
                    status:
                      mediaRows.length + (productQ.data?.images?.length ?? 0) >= 4
                        ? 'ok'
                        : mediaRows.length + (productQ.data?.images?.length ?? 0) > 0
                          ? 'warn'
                          : 'missing',
                    detail: `${mediaRows.length + (productQ.data?.images?.length ?? 0)} images`,
                  },
                ]}
                onJump={(id) => goToStep(id, { force: true })}
                onPublish={() => goToStep('approval', { force: true })}
                publishDisabled={!productId}
                publishLabel={lifecycle ? `Go to Publish · ${lifecycle.statusLabel}` : undefined}
              />
            </TabsContent>

            {/* PUBLISH */}
            <TabsContent value="approval">
              <div className="grid gap-4 lg:grid-cols-2">
                <ProductLifecyclePanel
                  productId={productId}
                  guidance={lifecycle}
                  loading={lifecycleQ.isLoading}
                  error={lifecycleQ.isError ? msg(lifecycleQ.error, 'Could not load') : null}
                  onNavigate={(id) => goToStep(id, { force: true })}
                  onSubmit={() => submitApproval.mutate()}
                  onApprove={() => approveProduct.mutate()}
                  onPublish={() => publishProduct.mutate()}
                  submitPending={submitApproval.isPending}
                  approvePending={approveProduct.isPending}
                  publishPending={publishProduct.isPending}
                />
                <PublishChecklist
                  overallPercent={Math.round(healthQ.data?.overallScore ?? previewMetaQ.data?.conversionReadiness?.score ?? 0)}
                  publishPending={publishProduct.isPending}
                  publishDisabled={!productId || !(lifecycle?.canPublish ?? false)}
                  // A published product with pending edits is NOT "already
                  // published" as far as this button goes — that state is what
                  // left an edited live product with no way to push the change
                  // out. `canPublish` now covers the publish_changes case.
                  publishedAlready={lifecycle?.status === 'published' && !lifecycle.hasUnpublishedChanges}
                  publishLabel={lifecycle?.nextAction?.code === 'publish_changes' ? 'Publish Changes' : undefined}
                  publishHint={
                    lifecycle && !lifecycle.canPublish && lifecycle.status !== 'published'
                      ? lifecycle.headline
                      : lifecycle && lifecycle.hasUnpublishedChanges && !lifecycle.canPublish
                        ? lifecycle.nextAction?.reason
                        : undefined
                  }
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
                      compliance.bisNumber || compliance.manufacturer || compliance.countryOfOrigin,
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
                      { key: 'content', label: 'Content', ok: hasContent, hint: 'Fill content or Generate All' },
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

            <StickyActionBar
              indicator={saveIndicator}
              errorMessage={saveLastError}
              onRetry={() => void runSaveForStep()}
              lastSavedLabel={
                lastSavedAt == null
                    ? null
                    : (() => {
                        const sec = Math.max(0, Math.round((Date.now() - lastSavedAt) / 1000));
                        if (sec < 5) return 'just now';
                        if (sec < 60) return `${sec} sec ago`;
                        return `${Math.floor(sec / 60)} min ago`;
                      })()
              }
              onPrevious={() => {
                const p = prevStepId(step, Boolean(productId));
                if (p) goToStep(p, { force: true });
              }}
              onSave={() => void runSaveForStep()}
              onContinue={() => {
                void (async () => {
                  if (
                    productId &&
                    (step === 'basic' ||
                      step === 'attributes' ||
                      step === 'seo' ||
                      step === 'compliance' ||
                      step === 'gifting' ||
                      step === 'specifications' ||
                      step === 'content' ||
                      step === 'variants')
                  ) {
                    const ok = await runSaveForStep();
                    if (!ok) return;
                  }
                  const n = nextStepId(step, Boolean(productId));
                  if (n) goToStep(n);
                })();
              }}
              previousDisabled={!prevStepId(step, Boolean(productId)) || saveManager.saving}
              continueDisabled={!nextStepId(step, Boolean(productId)) || saveManager.saving}
              saveDisabled={saveManager.saving || (!productId && step !== 'basic' && step !== 'template')}
              continueLabel={step === 'review' ? 'Go to Publish' : step === 'approval' ? 'Done' : 'Continue'}
            />
          </Tabs>
        </div>

        <SummaryHealthRail
          brandName={brandName}
          categoryName={categoryName}
          priceLabel={basePrice ? `₹${basePrice}` : undefined}
          variantCount={variantPricing.length}
          imageCount={mediaRows.length + (productQ.data?.images?.length ?? 0)}
          seoScore={healthQ.data?.seoScore ?? null}
          health={healthQ.data}
          status={status}
          inventoryOk={variantPricing.some((v) => (v.stockQty ?? 0) > 0)}
          onJump={(id) => goToStep(id, { force: true })}
        />
      </div>

      <AiAssistantDrawer
        step={step}
        onAction={onAiAction}
        notes={claudeNotes}
        onNotesChange={setClaudeNotes}
        onCancel={async () => {
          await productCompleteAi.cancel();
          setSuccess('AI generation cancelled');
        }}
        onRetry={() => {
          setError(null);
          void productCompleteAi.retry().catch((e) => {
            if ((e as Error)?.name === 'AbortError') return;
            setError(msg(e, 'AI retry failed'));
          });
        }}
        busy={aiBusy}
        activeJobId={aiJobId}
        stageLabel={productCompleteAi.stageLabel}
        stage={productCompleteAi.stage}
        jobError={productCompleteAi.error ?? (productCompleteAi.stage === 'failed' || productCompleteAi.stage === 'stuck' ? error : null)}
        autoOpen={productCompleteAi.resumedFromMount && aiBusy}
        onAutoOpenHandled={productCompleteAi.clearResumedFromMount}
      />
      <BrandCreateDialog
        open={brandDialogOpen}
        onOpenChange={setBrandDialogOpen}
        onCreated={(b) => {
          setBrandId(b.id);
          void brandsQ.refetch();
        }}
      />

      {collectionDialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-sm">
            <CardHeader>
              <CardTitle className="text-base">Create collection</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Collection name"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setCollectionDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!newCollectionName.trim()}
                  onClick={async () => {
                    try {
                      const res = await collectionsApi.create({
                        name: newCollectionName.trim(),
                        slug: newCollectionName
                          .trim()
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/(^-|-$)/g, ''),
                      });
                      const created = res.data as { id?: string };
                      await collectionsQ.refetch();
                      if (created?.id) {
                        setCollectionIds((prev) => [...prev, created.id!]);
                        markDirty();
                      }
                      setNewCollectionName('');
                      setCollectionDialogOpen(false);
                      setSuccess('Collection created');
                    } catch (e) {
                      setError(msg(e, 'Could not create collection'));
                    }
                  }}
                >
                  Create
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </>
  );
}

function AiAttrBadge({ flag }: { flag?: 'ai' | 'edited' }) {
  if (!flag) return null;
  return (
    <Badge variant="secondary" className="ml-1 text-[10px] font-normal">
      {flag === 'ai' ? 'Generated by AI' : 'Edited by Employee'}
    </Badge>
  );
}
