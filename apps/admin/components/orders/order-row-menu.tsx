'use client';

import Link from 'next/link';
import { Copy, ExternalLink, Eye, MoreVertical, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@repo/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@repo/ui/dropdown-menu';
import type { OrderListItem } from '@/lib/api';

export async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    // Clipboard is unavailable on insecure origins and some embedded browsers.
    toast.error(`Could not copy ${label.toLowerCase()} — select and copy it manually.`);
  }
}

/** Order ID with a one-click copy, so it can be pasted into Shiprocket or a support chat. */
export function CopyOrderId({ orderNumber }: { orderNumber: string }) {
  return (
    <button
      type="button"
      aria-label={`Copy order ID ${orderNumber}`}
      title="Copy order ID"
      onClick={(e) => {
        e.stopPropagation();
        void copyText(orderNumber, 'Order ID');
      }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Copy className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Row actions. Every item is a real link or a real clipboard action — nothing decorative. */
export function OrderRowMenu({ order, trackingUrl }: { order: OrderListItem; trackingUrl?: string | null }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 min-w-0 shrink-0"
          aria-label={`More actions for ${order.orderNumber}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link href={`/orders/${order.id}`}>
            <Eye className="mr-2 h-4 w-4" aria-hidden />
            Open order
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copyText(order.orderNumber, 'Order ID')}>
          <Copy className="mr-2 h-4 w-4" aria-hidden />
          Copy order ID
        </DropdownMenuItem>
        {order.shipment?.awbCode ? (
          <DropdownMenuItem onSelect={() => void copyText(order.shipment!.awbCode!, 'AWB')}>
            <Truck className="mr-2 h-4 w-4" aria-hidden />
            Copy AWB
          </DropdownMenuItem>
        ) : null}
        {trackingUrl ? (
          <DropdownMenuItem asChild>
            <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
              Track shipment
            </a>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
