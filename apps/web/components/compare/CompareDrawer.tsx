'use client';

import Link from 'next/link';
import Image from 'next/image';
import { X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@repo/ui/sheet';
import { useCompare } from '@/hooks/use-compare';
import { CompareEmpty } from './CompareEmpty';
import { formatPrice } from '@/lib/format';
import { LoadingRows } from '@/components/common/LoadingRows';
import { isOptimizableImageHost } from '@/lib/image-utils';

export function CompareDrawer() {
  const { isOpen, closeCompare, items, products, isLoading, remove } = useCompare();
  const productById = new Map(products.map((p) => [p.id, p]));

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCompare()}>
      <SheetContent
        side="right"
        className="flex w-full max-w-md flex-col border-l border-border/60 bg-surface-snow p-0 shadow-floating [&>button]:hidden"
        aria-label="Product compare"
      >
        <SheetHeader className="border-b border-border/60 px-4 py-4 text-left">
          <SheetTitle>Compare {items.length ? `(${items.length})` : ''}</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {!items.length ? (
            <CompareEmpty />
          ) : isLoading && !products.length ? (
            <LoadingRows rows={2} />
          ) : (
            <ul className="space-y-3">
              {items.map((item) => {
                const detail = productById.get(item.productId);
                const name = detail?.general.name ?? item.name;
                const imageUrl = detail ? (detail.media.find((m) => m.url)?.url ?? null) : item.imageUrl;
                const price = detail?.pricing.sellingPrice ?? item.basePrice;
                return (
                  <li key={item.productId} className="flex items-center gap-3 rounded-friendly border p-2">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                      {imageUrl ? (
                        <Image src={imageUrl} alt={name} fill className="object-cover" sizes="56px" unoptimized={!isOptimizableImageHost(imageUrl)} />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="text-sm text-muted-foreground">{formatPrice(price)}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      aria-label={`Remove ${name}`}
                      onClick={() => remove(item.productId)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-border/60 p-4">
            <Button asChild size="lg" className="w-full bg-spark-500 hover:bg-spark-600" onClick={closeCompare}>
              <Link href="/compare">Open full compare</Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
