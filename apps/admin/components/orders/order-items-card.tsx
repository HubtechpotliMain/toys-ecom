import Image from 'next/image';
import { ExternalLink, ImageOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { formatCurrency } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';

const STOREFRONT_ORIGIN =
  process.env.NEXT_PUBLIC_STOREFRONT_URL?.replace(/\/$/, '') ?? 'https://www.khilonajunction.com';

function ItemThumbnail({ imageUrl, name }: { imageUrl?: string | null; name: string }) {
  if (!imageUrl) {
    return (
      <div className="flex h-16 w-16 items-center justify-center rounded-md border bg-muted text-muted-foreground">
        <ImageOff className="h-6 w-6" />
      </div>
    );
  }
  return (
    <div className="relative h-16 w-16 overflow-hidden rounded-md border bg-muted">
      <Image src={imageUrl} alt={name} fill sizes="64px" className="object-cover" unoptimized />
    </div>
  );
}

/** Order line items with a product thumbnail linking through to the storefront PDP. */
export function OrderItemsCard({ items }: { items: OrderDetail['items'] }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-lg">Order Items ({items.length})</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-4 border-b pb-4 last:border-0 last:pb-0">
              {item.productSlug ? (
                <a
                  href={`${STOREFRONT_ORIGIN}/products/${item.productSlug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0"
                  title="View on storefront"
                >
                  <ItemThumbnail imageUrl={item.imageUrl} name={item.productName} />
                </a>
              ) : (
                <ItemThumbnail imageUrl={item.imageUrl} name={item.productName} />
              )}

              <div className="min-w-0 flex-1">
                {item.productSlug ? (
                  <a
                    href={`${STOREFRONT_ORIGIN}/products/${item.productSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline"
                  >
                    {item.productName}
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                  </a>
                ) : (
                  <p className="font-medium">{item.productName}</p>
                )}
                {item.variantSku ? <p className="text-xs text-muted-foreground">SKU: {item.variantSku}</p> : null}
                <p className="text-sm text-muted-foreground">
                  {Object.entries(item.variantAttributes)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ')}
                </p>
                <p className="text-sm text-muted-foreground">Qty: {item.quantity}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-medium">{formatCurrency(item.totalPrice)}</p>
                <p className="text-xs text-muted-foreground">{formatCurrency(item.unitPrice)} each</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
