'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { discoveryApi, mediaApi, productsApi } from '@/lib/api';
import { getQueryClient } from '@/lib/query-client';

interface FaqItem {
  question: string;
  answer: string;
}

interface DimensionDetail {
  id: string;
  type: string;
  slug: string;
  name: string;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  buyingGuide: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  faq: FaqItem[] | null;
}

export default function DiscoveryEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = getQueryClient();
  const [heroAssetId, setHeroAssetId] = useState<string | null>(null);

  const { data: dimensions } = useQuery({
    queryKey: ['discovery', 'all'],
    queryFn: async () => {
      const res = await discoveryApi.list();
      return (res.data ?? []) as DimensionDetail[];
    },
  });

  const { data: products } = useQuery({
    queryKey: ['products', 'picker'],
    queryFn: async () => {
      const res = await productsApi.list({ limit: 100 });
      return (res.data ?? []) as Array<{ id: string; name: string }>;
    },
  });

  const dimension = dimensions?.find((d) => d.id === id);
  const [form, setForm] = useState<Partial<DimensionDetail>>({});
  const [faqText, setFaqText] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());

  const merged = { ...dimension, ...form };

  useEffect(() => {
    if (dimension?.faq) setFaqText(JSON.stringify(dimension.faq, null, 2));
  }, [dimension?.id, dimension?.faq]);

  const cmsMutation = useMutation({
    mutationFn: async () => {
      let faq: FaqItem[] | undefined;
      try {
        faq = faqText.trim() ? (JSON.parse(faqText) as FaqItem[]) : [];
      } catch {
        throw new Error('Invalid FAQ JSON');
      }
      const updated = await discoveryApi.update(id, {
        heroTitle: merged.heroTitle,
        heroSubtitle: merged.heroSubtitle,
        heroImageUrl: merged.heroImageUrl,
        buyingGuide: merged.buyingGuide,
        seoTitle: merged.seoTitle,
        seoDescription: merged.seoDescription,
        faq,
      });
      if (heroAssetId) {
        await mediaApi.registerUsage(heroAssetId, { entityType: 'discovery_dimension', entityId: id, field: 'heroImageUrl' });
      }
      return updated;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['discovery'] }),
  });

  const productsMutation = useMutation({
    mutationFn: () =>
      discoveryApi.setProducts(
        id,
        [...selectedProducts].map((productId, sortOrder) => ({ productId, sortOrder })),
      ),
  });

  if (!dimension) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/discovery">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Link>
      </Button>
      <PageHeader title={dimension.name} description={`${dimension.type} / ${dimension.slug}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Landing CMS</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(
              [
                ['heroTitle', 'Hero title'],
                ['heroSubtitle', 'Hero subtitle'],
                ['heroImageUrl', 'Hero image URL'],
                ['seoTitle', 'SEO title'],
                ['seoDescription', 'SEO description'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="mb-1 block text-sm font-medium">{label}</label>
                <input
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  value={(merged[key] as string) ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                />
                {key === 'heroImageUrl' ? (
                  <div className="mt-2 rounded-md border bg-muted/30 p-3">
                    <p className="mb-2 text-sm font-medium">Upload hero image (DAM)</p>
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
                        if (assetId) setHeroAssetId(assetId);
                        setForm((f) => ({ ...f, heroImageUrl: publicUrl }));
                        e.target.value = '';
                      }}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      This links the hero image to this discovery page and prevents accidental deletion.
                    </p>
                  </div>
                ) : null}
              </div>
            ))}
            <div>
              <label className="mb-1 block text-sm font-medium">Buying guide</label>
              <textarea
                className="min-h-32 w-full rounded-md border px-3 py-2 text-sm"
                value={merged.buyingGuide ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, buyingGuide: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">FAQ (JSON array)</label>
              <textarea
                className="min-h-32 w-full rounded-md border px-3 py-2 font-mono text-sm"
                value={faqText}
                onChange={(e) => setFaqText(e.target.value)}
                placeholder={'[{"question":"...","answer":"..."}]'}
              />
            </div>
            <Button onClick={() => cmsMutation.mutate()} disabled={cmsMutation.isPending}>
              Save CMS fields
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Featured products</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Select products for this discovery experience.</p>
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
                  <span className="ml-auto shrink-0 font-mono text-tiny text-muted-foreground">
                    {p.id.slice(0, 8)}
                  </span>
                </label>
              ))}
            </div>
            <Button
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
