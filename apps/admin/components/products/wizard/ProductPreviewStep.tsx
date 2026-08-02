'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { pimApi } from '@/lib/api';
import type { ProductPreviewResponse } from '@repo/types';

/**
 * Pixel-oriented preview: renders PDPView in a storefront-like frame.
 * When NEXT_PUBLIC_STOREFRONT_URL is set, also offers an iframe of the live PDP
 * (same React tree customers see). Phase 3 moves shared PDP components into a package.
 */
export function ProductPreviewStep({
  productId,
  viewport,
  onViewportChange,
}: {
  productId: string;
  viewport: 'desktop' | 'mobile' | 'tablet';
  onViewportChange: (v: 'desktop' | 'mobile' | 'tablet') => void;
}) {
  const storeUrl = process.env.NEXT_PUBLIC_STOREFRONT_URL?.replace(/\/$/, '');
  const apiViewport: 'desktop' | 'mobile' = viewport === 'mobile' ? 'mobile' : 'desktop';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['pim', 'preview', productId, apiViewport],
    queryFn: async () => {
      const res = await pimApi.preview(productId, apiViewport);
      return res.data as ProductPreviewResponse;
    },
  });

  const product = data?.product;
  const hero =
    product?.media.find((m) => m.role === 'thumbnail' || m.role === 'gallery')?.url ??
    product?.media.find((m) => m.url)?.url ??
    null;
  const storePreviewHref = product && storeUrl ? `${storeUrl}/products/${product.slug}` : null;

  const frameMax =
    viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'max-w-5xl';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Customer View</h3>
          <p className="text-sm text-slate-500">Does it look right on the storefront?</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={viewport === 'desktop' ? 'default' : 'outline'}
            onClick={() => onViewportChange('desktop')}
          >
            Desktop
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewport === 'tablet' ? 'default' : 'outline'}
            onClick={() => onViewportChange('tablet')}
          >
            Tablet
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewport === 'mobile' ? 'default' : 'outline'}
            onClick={() => onViewportChange('mobile')}
          >
            Mobile
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => refetch()}>
            Refresh
          </Button>
          {storePreviewHref ? (
            <a
              href={storePreviewHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-accent"
            >
              Open storefront PDP
            </a>
          ) : null}
        </div>
      </div>

      {isLoading ? <p className="text-sm text-slate-500">Loading preview…</p> : null}
      {isError ? (
        <p className="text-sm text-red-700">Could not load preview. Save product data and retry.</p>
      ) : null}

      {product ? (
        <div
          className={`mx-auto overflow-hidden rounded-xl border border-[#e8e0d4] ${frameMax}`}
          style={{ background: '#F7F3EB' }}
        >
          <div className={`grid gap-6 p-5 ${viewport === 'desktop' ? 'md:grid-cols-2' : ''}`}>
            <div className="relative aspect-square overflow-hidden rounded-lg bg-[#ebe4d8]">
              {hero ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hero} alt={product.general.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">No media yet</div>
              )}
            </div>
            <div className="space-y-3">
              {product.general.brand ? (
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {product.general.brand.name}
                </p>
              ) : null}
              <h2 className="text-2xl font-semibold leading-tight text-slate-900">{product.general.name}</h2>
              {product.reviews.summary.reviewCount > 0 ? (
                <p className="text-sm text-slate-600">
                  ★ {product.reviews.summary.averageRating.toFixed(1)} · {product.reviews.summary.reviewCount}{' '}
                  reviews
                </p>
              ) : null}
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-slate-900">₹{product.pricing.sellingPrice}</span>
                {product.pricing.compareAtPrice ? (
                  <span className="text-sm text-slate-400 line-through">₹{product.pricing.compareAtPrice}</span>
                ) : null}
              </div>
              {product.general.shortDescription ? (
                <p className="text-sm leading-relaxed text-slate-600">{product.general.shortDescription}</p>
              ) : null}
              {product.variants.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  {product.variants.slice(0, 8).map((v) => (
                    <Badge key={v.id} variant="outline" className="border-slate-300 bg-white/70 text-slate-700">
                      {v.sku}
                    </Badge>
                  ))}
                </div>
              ) : null}
              <div className="flex gap-2 pt-2">
                <Button type="button" disabled className="bg-[#F5C518] text-slate-900 hover:bg-[#F5C518]">
                  Add to Cart
                </Button>
                <Button type="button" variant="outline" disabled>
                  Buy Now
                </Button>
              </div>
              {product.content.length > 0 ? (
                <div className="space-y-2 border-t border-[#e8e0d4] pt-3">
                  {product.content.slice(0, 4).map((c) => (
                    <div key={c.id}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {c.section.replace(/_/g, ' ')}
                      </p>
                      <p className="text-sm text-slate-700">
                        {Array.isArray(c.items) ? `${c.items.length} items` : 'Content ready'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {storeUrl && product.slug ? (
            <div className="border-t border-[#e8e0d4] bg-white/40 p-3">
              <p className="mb-2 text-xs font-medium text-slate-500">Live storefront iframe</p>
              <iframe
                title="Storefront PDP preview"
                src={`${storeUrl}/products/${product.slug}`}
                className={`w-full rounded-md border border-[#e8e0d4] bg-white ${
                  viewport === 'mobile' ? 'h-[640px]' : viewport === 'tablet' ? 'h-[700px]' : 'h-[720px]'
                }`}
                sandbox="allow-same-origin allow-scripts allow-forms"
              />
            </div>
          ) : (
            <p className="border-t border-[#e8e0d4] px-5 py-3 text-xs text-slate-500">
              Set NEXT_PUBLIC_STOREFRONT_URL to embed the real storefront PDP (pixel-perfect).
            </p>
          )}
        </div>
      ) : null}

      {data?.conversionReadiness ? (
        <p className="text-sm text-slate-600">
          Conversion readiness: {data.conversionReadiness.score}% (
          {data.conversionReadiness.expectedConversionLabel})
        </p>
      ) : null}
    </div>
  );
}
