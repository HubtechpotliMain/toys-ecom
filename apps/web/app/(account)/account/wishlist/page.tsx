'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { wishlistApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useCart } from '@/hooks/use-cart';
import type { WishlistItem } from '@/lib/api-types';
import { formatPrice } from '@/lib/format';
import { EmptyState } from '@/components/common/EmptyState';
import { Trash2, ShoppingCart } from 'lucide-react';

export default function WishlistPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { addItem } = useCart();

  const loadWishlist = async () => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    try {
      const res = await wishlistApi.getWishlist(token);
      setItems(res.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWishlist();
  }, []);

  const handleRemove = async (itemId: string) => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    await wishlistApi.removeItem(itemId, token);
    loadWishlist();
  };

  return (
    <>
      <PageHeader title="Wishlist" description="Items you've saved for later" />
      {loading ? (
        <p className="text-muted-foreground">Loading wishlist...</p>
      ) : items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex gap-4 p-4">
                <Link href={`/products/${item.productSlug}`} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                  {item.imageUrl ? (
                    <Image src={item.imageUrl} alt={item.productName} fill className="object-cover" sizes="80px" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No img</div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col">
                  <Link href={`/products/${item.productSlug}`} className="font-medium hover:text-primary line-clamp-2">
                    {item.productName}
                  </Link>
                  <p className="mt-1 font-semibold">{formatPrice(item.price)}</p>
                  <div className="mt-auto flex gap-2">
                    <Button
                      size="sm"
                      disabled={!item.inStock}
                      onClick={() => addItem({ variantId: item.variantId, quantity: 1 })}
                    >
                      <ShoppingCart className="mr-1 h-3 w-3" />
                      Add to cart
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleRemove(item.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="Your wishlist is empty" description="Save items you love for later." />
      )}
    </>
  );
}
