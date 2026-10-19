import Image from 'next/image';
import { ExternalLink, ImageOff, ShoppingBag } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';
import { DetailCard } from './order-detail-ui';

const STOREFRONT_ORIGIN =
  process.env.NEXT_PUBLIC_STOREFRONT_URL?.replace(/\/$/, '') ?? 'https://www.khilonajunction.com';

function Thumb({ imageUrl, name }: { imageUrl?: string | null; name: string }) {
  return (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/[0.08] bg-muted text-muted-foreground">
      {imageUrl ? (
        <Image src={imageUrl} alt={name} fill sizes="48px" className="object-cover" unoptimized />
      ) : (
        <ImageOff className="h-5 w-5" aria-label="No image" />
      )}
    </span>
  );
}

const num = (v: string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

function Row({ label, value, strong, muted }: { label: string; value: React.ReactNode; strong?: boolean; muted?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between gap-3 border-t border-black/[0.08] pt-2 text-base font-bold' : 'flex justify-between gap-3 text-sm'}>
      <dt className={strong ? '' : muted ? 'text-muted-foreground' : 'text-muted-foreground'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * Line items and the price breakdown in one card, so "what was bought" and "what
 * it added up to" read together. Figures are the stored order totals — nothing
 * is recomputed here.
 */
export function OrderItemsCard({ order }: { order: OrderDetail }) {
  const { items } = order;
  const isCod = order.paymentMethod === 'cod';
  const tax = num(order.taxAmount);
  return (
    <DetailCard id="items" title={`Items (${items.length})`} icon={<ShoppingBag className="h-4 w-4" aria-hidden />} bodyClassName="p-0">
      <ul className="divide-y divide-black/[0.06]">
        {items.map((item) => {
          const href = item.productSlug ? `${STOREFRONT_ORIGIN}/products/${item.productSlug}` : null;
          const attrs = Object.entries(item.variantAttributes ?? {})
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ');
          return (
            <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
              {href ? (
                <a href={href} target="_blank" rel="noreferrer" title="View on storefront" className="shrink-0">
                  <Thumb imageUrl={item.imageUrl} name={item.productName} />
                </a>
              ) : (
                <Thumb imageUrl={item.imageUrl} name={item.productName} />
              )}
              <div className="min-w-0 flex-1">
                {href ? (
                  <a href={href} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-sm font-semibold hover:text-primary hover:underline">
                    <span className="truncate">{item.productName}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
                  </a>
                ) : (
                  <p className="truncate text-sm font-semibold">{item.productName}</p>
                )}
                <p className="truncate text-xs text-muted-foreground">
                  {item.variantSku ? <span className="font-mono">{item.variantSku}</span> : null}
                  {attrs ? `${item.variantSku ? ' · ' : ''}${attrs}` : ''}
                </p>
              </div>
              <div className="hidden text-right text-xs text-muted-foreground sm:block">
                <p className="tabular-nums">
                  {formatCurrency(item.unitPrice)} × {item.quantity}
                </p>
              </div>
              <p className="w-20 shrink-0 text-right text-sm font-semibold tabular-nums">{formatCurrency(item.totalPrice)}</p>
            </li>
          );
        })}
      </ul>

      <dl className="space-y-1 border-t border-black/[0.08] bg-muted/30 px-4 py-3 sm:ml-auto sm:max-w-sm sm:border-l sm:rounded-tl-xl">
        <Row label="Items subtotal" value={formatCurrency(order.subtotal)} />
        {num(order.discountAmount) > 0 ? <Row label="Discount" value={`− ${formatCurrency(order.discountAmount)}`} /> : null}
        <Row label="Delivery" value={num(order.shippingAmount) > 0 ? formatCurrency(order.shippingAmount) : 'Free'} />
        {num(order.codFee) > 0 ? <Row label="COD handling fee" value={formatCurrency(order.codFee)} /> : null}
        {tax > 0 ? <Row label={`GST included${num(order.igst) > 0 ? ' (IGST)' : ' (CGST + SGST)'}`} value={formatCurrency(order.taxAmount)} muted /> : null}
        <Row label={isCod ? 'Total to collect' : 'Order total'} value={formatCurrency(order.totalAmount)} strong />
        {isCod ? (
          <p className="pt-1 text-xs text-muted-foreground">
            {order.paymentStatus === 'captured' ? 'COD collection recorded.' : 'Expected on delivery — not yet received.'}
          </p>
        ) : null}
      </dl>
    </DetailCard>
  );
}
