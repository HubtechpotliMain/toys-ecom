'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { productsApi, plmApi } from '@/lib/api';

export default function ProductPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    void params.then((p) => setId(p.id));
  }, [params]);

  const { data: token } = useQuery({
    enabled: !!id,
    queryKey: ['plm', 'preview-token', id],
    queryFn: async () => {
      const res = await plmApi.previewToken(id!);
      return res.data as { token: string };
    },
  });

  const { data: product } = useQuery({
    enabled: !!id,
    queryKey: ['products', 'preview', id],
    queryFn: async () => {
      // Admin product read returns the assembled view: name under
      // product.general, SEO under product.seo (this page used to read them
      // from the top level and rendered "Product" / an empty SEO preview).
      const res = await productsApi.get(id!);
      const view = (res.data as {
        product?: {
          general?: { name?: string; shortDescription?: string | null };
          seo?: { metaTitle?: string | null; metaDescription?: string | null } | null;
        };
      } | null)?.product;
      return {
        name: view?.general?.name ?? '',
        shortDescription: view?.general?.shortDescription ?? null,
        metaTitle: view?.seo?.metaTitle ?? null,
        metaDescription: view?.seo?.metaDescription ?? null,
      };
    },
  });

  if (!id) return null;

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Preview: {product?.name ?? 'Product'}</h1>
          <p className="text-sm text-muted-foreground">Admin-only preview (reads database, no AI)</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={() => setViewport('desktop')}>Desktop</button>
          <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={() => setViewport('mobile')}>Mobile</button>
          <Link href={`/products/${id}`} className="rounded-md border px-3 py-1 text-sm">Back to editor</Link>
        </div>
      </div>
      <div className={`mx-auto rounded-lg border bg-background p-4 ${viewport === 'mobile' ? 'max-w-sm' : 'max-w-4xl'}`}>
        <h2 className="text-2xl font-bold">{product?.name}</h2>
        <p className="mt-2 text-muted-foreground">{product?.shortDescription}</p>
        <div className="mt-6 rounded-md bg-muted p-4 text-sm">
          <p className="font-medium">SEO preview</p>
          <p className="text-blue-700">{product?.metaTitle ?? product?.name}</p>
          <p className="text-green-700">toyecom.com/products/…</p>
          <p>{product?.metaDescription}</p>
        </div>
        {token?.token ? <p className="mt-4 text-xs text-muted-foreground">Preview token active</p> : null}
      </div>
    </div>
  );
}
