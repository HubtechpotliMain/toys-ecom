'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpLeft, Search, Tag } from 'lucide-react';
import { splitTypedPrefix } from '@/lib/search/grapheme';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { formatPrice } from '@/lib/format';
import { isOptimizableImageHost } from '@/lib/image-utils';
import type { SearchNavItem } from '@/lib/search/search-types';
import { cn } from '@/lib/utils';

interface RowProps {
  item: SearchNavItem;
  active: boolean;
  onSelect: (item: SearchNavItem) => void;
}

/** "gaa|di toy" — what was typed is muted, what the suggestion adds stands out. */
function Highlighted({ label, typed }: { label: string; typed: string }) {
  // Split on a whole-letter boundary: a Hindi consonant must keep its vowel sign.
  const parts = splitTypedPrefix(label, typed);
  if (parts) {
    return (
      <>
        <span className="text-mp-text-tertiary">{parts.typed}</span>
        <span className="font-semibold text-mp-text-primary">{parts.rest}</span>
      </>
    );
  }
  return <span className="font-medium text-mp-text-primary">{label}</span>;
}

function Thumb({ src, size }: { src?: string | null; size: number }) {
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-mp-xs bg-mp-surface-muted"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={`${size}px`}
          className="object-cover"
          loading="lazy"
          unoptimized={!isOptimizableImageHost(src)}
        />
      ) : (
        <Search className="h-4 w-4 text-mp-text-tertiary" />
      )}
    </span>
  );
}

const rowBase =
  'flex w-full items-center gap-3 rounded-mp-sm px-3 text-left transition-colors duration-mp-instant motion-reduce:transition-none';
const rowState = (active: boolean) => (active ? 'bg-mp-surface-muted' : 'hover:bg-mp-surface-muted');

/**
 * A search suggestion. Tapping the row searches; the ↖ button only copies the
 * text into the box so the shopper can keep typing (Flipkart's "fill" arrow).
 */
export function QueryRow({
  item,
  active,
  onSelect,
  typed,
  onFill,
  showThumb = true,
}: RowProps & { typed: string; onFill?: (text: string) => void; showThumb?: boolean }) {
  const replace = useSearchLinkReplace();
  const isCorrection = item.suggestionType === 'correction';
  return (
    <div className={cn('group flex items-center', rowState(active), 'rounded-mp-sm')}>
      <Link
        href={item.href}
        replace={replace}
        tabIndex={-1}
        onClick={() => onSelect(item)}
        className={cn(rowBase, 'min-h-12 flex-1 py-1.5 hover:bg-transparent active:bg-transparent')}
      >
        {showThumb ? (
          item.type === 'brand' ? (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-mp-xs bg-mp-surface-muted" aria-hidden>
              <Tag className="h-4 w-4 text-mp-text-tertiary" />
            </span>
          ) : (
            <Thumb src={item.thumbnailUrl} size={40} />
          )
        ) : (
          <Search className="h-4 w-4 shrink-0 text-mp-text-tertiary" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-mp-lg">
            {isCorrection ? <span className="font-semibold text-mp-text-primary">{item.label}</span> : <Highlighted label={item.label} typed={typed} />}
          </span>
          {item.scope ? (
            <span className="block truncate text-mp-sm font-medium text-joy-700">in {item.scope}</span>
          ) : item.type === 'brand' ? (
            <span className="block text-mp-sm text-mp-text-tertiary">Brand</span>
          ) : null}
        </span>
      </Link>
      {onFill && item.fillText ? (
        <button
          type="button"
          onClick={() => onFill(item.fillText!)}
          aria-label={`Use “${item.fillText}” and keep typing`}
          className="mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-mp-text-tertiary hover:bg-mp-surface-base hover:text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
        >
          <ArrowUpLeft className="h-[18px] w-[18px]" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/** Compact product shortcut: image, one or two lines of name, real price. */
export function ProductRow({ item, active, onSelect, nameLines = 1 }: RowProps & { nameLines?: 1 | 2 }) {
  const replace = useSearchLinkReplace();
  const product = item.product!;
  const selling = Number(product.pricing.sellingPrice);
  const mrp = product.pricing.mrp == null ? null : Number(product.pricing.mrp);
  const off = mrp && mrp > selling ? Math.round(((mrp - selling) / mrp) * 100) : 0;
  return (
    <Link
      href={item.href}
      replace={replace}
      tabIndex={-1}
      onClick={() => onSelect(item)}
      className={cn(rowBase, 'min-h-[60px] py-1.5', rowState(active))}
    >
      <Thumb src={product.thumbnailUrl} size={48} />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-mp-md font-medium text-mp-text-primary', nameLines === 1 ? 'truncate' : 'line-clamp-2')}>
          {product.name}
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-mp-sm">
          <span className="font-semibold text-mp-text-primary">{formatPrice(product.pricing.sellingPrice)}</span>
          {off > 0 ? (
            <>
              <span className="text-mp-text-tertiary line-through">
                <span className="sr-only">MRP </span>
                {formatPrice(mrp!)}
              </span>
              <span className="font-semibold text-mp-success">{off}% off</span>
            </>
          ) : null}
          {'inStock' in product && product.inStock === false ? (
            <span className="text-mp-text-tertiary">Out of stock</span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}

export function ViewAllRow({ item, active, onSelect }: RowProps) {
  const replace = useSearchLinkReplace();
  return (
    <Link
      href={item.href}
      replace={replace}
      tabIndex={-1}
      onClick={() => onSelect(item)}
      className={cn(
        rowBase,
        'min-h-12 justify-between py-2 font-semibold text-joy-700',
        active ? 'bg-mp-surface-muted' : 'hover:bg-mp-surface-muted',
      )}
    >
      <span className="truncate">{item.label}</span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
    </Link>
  );
}

/** An option wrapper: the element `aria-activedescendant` points at. */
export function Option({ item, active, children }: { item: SearchNavItem; active: boolean; children: React.ReactNode }) {
  return (
    <li id={item.id} role="option" aria-selected={active} className="list-none">
      {children}
    </li>
  );
}
