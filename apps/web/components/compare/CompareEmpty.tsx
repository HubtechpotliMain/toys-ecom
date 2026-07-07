'use client';

import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { Scale } from 'lucide-react';

export function CompareEmpty() {
  return (
    <EmptyStateIllustrated
      title="Nothing to compare yet"
      description="Add up to 4 toys to compare specs, price, and ratings side by side."
      icon={Scale}
      primaryAction={{ label: 'Browse products', href: '/products' }}
    />
  );
}
