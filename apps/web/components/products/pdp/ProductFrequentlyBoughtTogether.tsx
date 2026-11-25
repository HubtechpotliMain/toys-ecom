'use client';

import { useMemo, useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import type { CardView, PDPView } from '@repo/types';
import { Button } from '@repo/ui/button';
import { cartBump } from '@repo/ui/motion';
import { ProductCard } from '@/components/products/ProductCard';
import { useCart } from '@/hooks/use-cart';
import { useRecommendations } from '@/hooks/use-recommendations';
import { catalogApi } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { pdpDefaultVariant, pdpMediaImages, toProductCardProduct } from '@/lib/product-view/adapters';
import { cn } from '@/lib/utils';

interface ProductFrequentlyBoughtTogetherProps {
  product: PDPView;
}

interface BundleItem {
  card: CardView;
  /** Known up front for the anchor product; resolved on demand for companions. */
  variantId: string | null;
  inStock: boolean;
}

function anchorCardView(product: PDPView, inStock: boolean): CardView {
  return {
    id: product.id,
    slug: product.slug,
    name: product.general.name,
    brand: product.general.brand
      ? { id: product.general.brand.id, name: product.general.brand.name, slug: product.general.brand.slug }
      : null,
    thumbnailUrl: pdpMediaImages(product)[0]?.url ?? null,
    pricing: product.pricing,
    inStock,
    flags: product.general.flags,
    averageRating: product.reviews?.summary?.averageRating ?? null,
    reviewCount: product.reviews?.summary?.reviewCount ?? 0,
  };
}

/** Prefer an in-stock default variant — mirrors ProductBuyBox's selection logic. */
async function resolveVariantId(slug: string): Promise<string | null> {
  try {
    const res = await catalogApi.getProduct(slug);
    const variants = res.data?.product?.variants ?? [];
    const variant =
      variants.find((v) => v.isDefault && v.inventory?.inStock) ??
      variants.find((v) => v.inventory?.inStock) ??
      variants[0];
    return variant?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * "Build the Play Set" — the current product plus real frequently-bought-together
 * companions, each independently selectable, with a running total and one-click add.
 * Hidden entirely when there's no real companion data (never invents recommendations).
 */
export function ProductFrequentlyBoughtTogether({ product }: ProductFrequentlyBoughtTogetherProps) {
  const { addItem, isAdding } = useCart();
  const anchorVariant = pdpDefaultVariant(product);
  const { data: companions = [], isLoading } = useRecommendations(
    'frequently_bought_together',
    product.id,
    3,
  );

  const items: BundleItem[] = useMemo(() => {
    const anchorInStock = Boolean(anchorVariant?.inventory?.inStock);
    const anchor: BundleItem = {
      card: anchorCardView(product, anchorInStock),
      variantId: anchorVariant?.id ?? null,
      inStock: anchorInStock,
    };
    const rest: BundleItem[] = companions
      .filter((c) => c.id !== product.id)
      .slice(0, 3)
      .map((c) => ({ card: c, variantId: null, inStock: c.inStock !== false }));
    return [anchor, ...rest];
  }, [product, anchorVariant, companions]);

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.inStock).map((i) => i.card.id)),
  );
  const [adding, setAdding] = useState(false);

  const toggle = (id: string, inStock: boolean) => {
    if (!inStock) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = items.filter((i) => selected.has(i.card.id));
  const total = selectedItems.reduce((sum, i) => sum + Number(i.card.pricing?.sellingPrice ?? 0), 0);

  if (isLoading || items.length < 2) return null;

  const handleAddAll = async () => {
    if (!selectedItems.length || adding) return;
    setAdding(true);
    try {
      const resolved = await Promise.all(
        selectedItems.map(async (i) => i.variantId ?? (await resolveVariantId(i.card.slug))),
      );
      resolved.forEach((variantId) => {
        if (variantId) addItem({ variantId, quantity: 1 });
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="space-y-5">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Frequently Bought Together</h2>

      <div className="flex flex-wrap items-stretch gap-2 sm:flex-nowrap sm:gap-3">
        {items.map((item, i) => {
          const isSelected = selected.has(item.card.id);
          return (
            <div key={item.card.id} className="flex items-stretch gap-2 sm:gap-3">
              {i > 0 && (
                <span className="flex items-center text-surface-ink-muted" aria-hidden>
                  <Plus className="h-4 w-4" />
                </span>
              )}
              <div className="relative w-[42vw] max-w-[160px] sm:w-[160px]">
                <button
                  type="button"
                  onClick={() => toggle(item.card.id, item.inStock)}
                  disabled={!item.inStock}
                  aria-pressed={isSelected}
                  aria-label={`${isSelected ? 'Remove' : 'Include'} ${item.card.name} in bundle`}
                  className={cn(
                    'absolute left-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center border transition-colors',
                    isSelected
                      ? 'border-spark-600 bg-spark-500 text-surface-ink'
                      : 'border-surface-ink/20 bg-white text-transparent',
                    !item.inStock && 'cursor-not-allowed opacity-40',
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <div className={cn('h-full transition-opacity', !isSelected && 'opacity-50')}>
                  <ProductCard
                    product={toProductCardProduct(item.card)}
                    size="sm"
                    variant="catalog"
                    showWishlist={false}
                    showQuickView={false}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-surface-ink/10 pt-4">
        <p className="text-sm text-surface-ink-muted">
          {selectedItems.length} item{selectedItems.length === 1 ? '' : 's'} selected ·{' '}
          <span className="font-display text-lg font-bold text-surface-ink">{formatPrice(total)}</span>
        </p>
        <motion.div animate={isAdding ? cartBump : undefined}>
          <Button
            size="lg"
            className="h-11 rounded-sm bg-spark-500 font-semibold text-surface-ink hover:bg-spark-600"
            onClick={handleAddAll}
            disabled={!selectedItems.length || adding}
          >
            {adding ? 'Adding…' : `Add ${selectedItems.length || ''} to Cart`}
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
