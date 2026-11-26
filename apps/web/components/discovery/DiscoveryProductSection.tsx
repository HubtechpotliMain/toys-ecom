'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '@repo/ui/button';
import { ProductCard } from '@/components/products/ProductCard';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { useRolloutFlag } from '@/components/flags/RolloutFlags';
import { toProductCardProduct } from '@/lib/product-view/adapters';
import { discoveryApi } from '@/lib/api';
import type { Brand, SearchView } from '@/lib/api-types';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'price_asc', label: 'Price ↑' },
  { value: 'price_desc', label: 'Price ↓' },
] as const;

/** Page sizes the two fetches below use; continuous loading must ask for the same. */
const LANDING_PAGE_SIZE = 20;
const FILTERED_PAGE_SIZE = 48;

const PRICE_CHIPS = [
  { label: 'Under ₹500', min: undefined, max: 500 },
  { label: '₹500–999', min: 500, max: 999 },
  { label: '₹1000+', min: 1000, max: undefined },
] as const;

interface DiscoveryProductSectionProps {
  type: string;
  slug: string;
  initialProducts: SearchView[];
  total: number;
  brands: Brand[];
}

export function DiscoveryProductSection({
  type,
  slug,
  initialProducts,
  total,
  brands,
}: DiscoveryProductSectionProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [products, setProducts] = useState(initialProducts);
  const [count, setCount] = useState(total);
  const [loading, setLoading] = useState(false);
  /** Which fetch `products` came from: the server's first page, or a filtered one. */
  const [shown, setShown] = useState({ filtered: false, version: 0 });
  const continuous = useRolloutFlag('PLP_CONTINUOUS_SCROLL');
  const parentRef = useRef<HTMLDivElement>(null);

  const sort = searchParams.get('sort') ?? 'newest';
  const brand = searchParams.get('brand') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value === null || value === '') params.delete(key);
        else params.set(key, value);
      });
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  // A NEW first page from the server replaces what is shown. Not on mount:
  // the list may just have restored what the shopper had loaded (Back), and
  // remounting it here would throw that away.
  const serverBatch = useRef(initialProducts);
  useEffect(() => {
    if (serverBatch.current === initialProducts) return;
    serverBatch.current = initialProducts;
    setProducts(initialProducts);
    setCount(total);
    setShown((s) => ({ filtered: false, version: s.version + 1 }));
  }, [initialProducts, total]);

  useEffect(() => {
    const hasFilters = sort !== 'newest' || brand || minPrice || maxPrice;
    if (!hasFilters) return;

    let cancelled = false;
    setLoading(true);
    discoveryApi
      .getProducts(type, slug, {
        sort: sort as 'newest' | 'popular' | 'price_asc' | 'price_desc',
        brand: brand || undefined,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        limit: FILTERED_PAGE_SIZE,
      })
      .then((res) => {
        if (cancelled) return;
        setProducts(res.data ?? []);
        setCount(res.meta?.total ?? res.data?.length ?? 0);
        setShown((s) => ({ filtered: true, version: s.version + 1 }));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [type, slug, sort, brand, minPrice, maxPrice]);

  const useVirtual = products.length > 50;
  const cols = 4;
  const rowCount = Math.ceil(products.length / cols);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 320,
    overscan: 2,
    enabled: useVirtual,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SORT_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            size="sm"
            variant={sort === opt.value ? 'default' : 'outline'}
            onClick={() => updateParams({ sort: opt.value })}
          >
            {opt.label}
          </Button>
        ))}
      </div>
      {brands.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Brand:</span>
          <Button
            size="sm"
            variant={!brand ? 'default' : 'outline'}
            onClick={() => updateParams({ brand: null })}
          >
            All
          </Button>
          {brands.slice(0, 6).map((b) => (
            <Button
              key={b.id}
              size="sm"
              variant={brand === b.slug ? 'default' : 'outline'}
              onClick={() => updateParams({ brand: b.slug })}
            >
              {b.name}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {PRICE_CHIPS.map((chip) => {
          const active =
            (chip.min?.toString() ?? '') === minPrice && (chip.max?.toString() ?? '') === maxPrice;
          return (
            <Button
              key={chip.label}
              size="sm"
              variant={active ? 'default' : 'outline'}
              onClick={() =>
                updateParams({
                  minPrice: chip.min?.toString() ?? null,
                  maxPrice: chip.max?.toString() ?? null,
                })
              }
            >
              {chip.label}
            </Button>
          );
        })}
      </div>

      {loading && <p className="text-sm text-muted-foreground">Updating results…</p>}

      {products.length === 0 ? (
        <p className="text-muted-foreground">No products match these filters.</p>
      ) : continuous && !loading ? (
        // The rest of the list follows on scroll, asked for with the same
        // filters and page size as the batch already shown.
        <ProductListingLoadMore
          key={shown.version}
          initialProducts={products}
          page={1}
          limit={shown.filtered ? FILTERED_PAGE_SIZE : LANDING_PAGE_SIZE}
          total={count}
          source={{ kind: 'discovery', type, slug }}
          filters={
            shown.filtered
              ? {
                  sort,
                  brand: brand || undefined,
                  minPrice: minPrice ? Number(minPrice) : undefined,
                  maxPrice: maxPrice ? Number(maxPrice) : undefined,
                }
              : {}
          }
          pathname={`/explore/${type}/${slug}`}
          searchParams={shown.filtered ? { sort, brand, minPrice, maxPrice } : {}}
          variant="boarding"
          gap="roomy"
          paged={false}
          listId={`${type}_${slug}`}
        />
      ) : useVirtual ? (
        <div ref={parentRef} className="h-[min(70vh,900px)] overflow-auto">
          <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const start = virtualRow.index * cols;
              const rowProducts = products.slice(start, start + cols);
              return (
                <div
                  key={virtualRow.key}
                  className="absolute left-0 top-0 grid w-full grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                >
                  {rowProducts.map((product, i) => (
                    <ProductCard key={product.id} product={toProductCardProduct(product)} priority={virtualRow.index === 0 && i < 2} />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={toProductCardProduct(product)} priority={i < 4} />
          ))}
        </div>
      )}

      {/* With continuous loading the list keeps its own running count. */}
      {continuous && !loading && count > products.length ? null : (
        <p className="text-sm text-muted-foreground">
          Showing {products.length} of {count} products
        </p>
      )}
    </div>
  );
}
