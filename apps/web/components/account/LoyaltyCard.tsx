'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { useLoyaltyBalance } from '@/hooks/use-loyalty';
import { Gift } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';

export function LoyaltyCard() {
  const { data: balance, isLoading } = useLoyaltyBalance();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift className="h-4 w-4" />
          Loyalty balance
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-14 w-40" />
        ) : (
          <>
            <p className="text-3xl font-bold">{balance?.balance ?? 0} pts</p>
            <p className="mt-1 text-sm capitalize text-muted-foreground">
              {balance?.tier ?? 'member'} tier · {balance?.lifetimeEarned ?? 0} lifetime earned
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
