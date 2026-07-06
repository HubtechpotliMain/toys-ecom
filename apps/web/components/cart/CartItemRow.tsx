import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@repo/ui/button';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { CartItem } from '@repo/types';
import { formatPrice, variantLabel } from '@/lib/format';

interface CartItemRowProps {
  item: CartItem;
  onUpdate: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
}

export function CartItemRow({ item, onUpdate, onRemove }: CartItemRowProps) {
  return (
    <div className="flex gap-4 border-b py-4 last:border-0">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={item.productName} fill className="object-cover" sizes="96px" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No img</div>
        )}
      </div>
      <div className="flex flex-1 flex-col">
        <Link href={`/products/${item.productName}`} className="font-medium hover:text-primary">
          {item.productName}
        </Link>
        {Object.keys(item.variantAttributes).length > 0 && (
          <p className="text-sm text-muted-foreground">{variantLabel(item.variantAttributes)}</p>
        )}
        <p className="mt-1 font-semibold">{formatPrice(item.price)}</p>
        <div className="mt-auto flex items-center gap-2">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => onUpdate(item.id, Math.max(1, item.quantity - 1))}>
            <Minus className="h-3 w-3" />
          </Button>
          <span className="w-8 text-center text-sm">{item.quantity}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => onUpdate(item.id, item.quantity + 1)}>
            <Plus className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="icon" className="ml-auto text-destructive" onClick={() => onRemove(item.id)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
