'use client';

import { useEffect } from 'react';
import { useCart } from '@/hooks/use-cart';

export function CartInitializer() {
  const { refetch } = useCart();

  useEffect(() => {
    refetch();
  }, [refetch]);

  return null;
}
