'use client';

import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { Heart } from 'lucide-react';

interface WishlistEmptyProps {
  onClose?: () => void;
}

export function WishlistEmpty({ onClose }: WishlistEmptyProps) {
  return (
    <EmptyStateIllustrated
      title="Your wishlist is empty"
      description="Save toys you love and come back anytime. Prices and stock update automatically."
      icon={Heart}
      primaryAction={{ label: 'Explore toys', href: '/explore', onClick: onClose }}
      secondaryAction={{ label: 'Browse bestsellers', href: '/products' }}
    />
  );
}
