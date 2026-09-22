'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Tag, Loader2, Info } from 'lucide-react';
import { pricingApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { parseMoney, formatPrice } from '@/lib/format';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@repo/ui/tooltip';

interface AvailableCouponsProps {
  onApply: (code: string) => void;
  isApplying?: boolean;
  subtotal: number | string;
}

export function AvailableCoupons({ onApply, isApplying, subtotal }: AvailableCouponsProps) {
  const { isAuthenticated, isLoading: authLoading, token } = useAuth();
  
  const { data: couponsResponse, isLoading } = useQuery({
    queryKey: ['available-coupons'],
    queryFn: () => pricingApi.availableCoupons(token ?? undefined),
    enabled: isAuthenticated && !authLoading,
  });

  const coupons = couponsResponse?.data;

  if (!isAuthenticated && !authLoading) {
    return (
      <div className="rounded-friendly border border-joy-100 bg-joy-50/50 p-4 text-center">
        <p className="text-sm text-joy-800">Sign in to view available coupons for your account.</p>
      </div>
    );
  }

  if (isLoading || authLoading) {
    return (
      <div className="flex justify-center p-6">
        <Loader2 className="h-6 w-6 animate-spin text-joy-500" />
      </div>
    );
  }

  if (!coupons?.length) {
    return (
      <div className="rounded-friendly border border-border/60 bg-surface-snow p-4 text-center text-sm text-muted-foreground">
        No coupons are currently available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-joy-900">Available Coupons</h3>
      <div className="max-h-[300px] overflow-y-auto pr-4">
        <div className="space-y-3">
          {coupons.map((coupon) => {
            const minAmount = coupon.minOrderAmount ? parseMoney(coupon.minOrderAmount) : 0;
            const subtotalNum = typeof subtotal === 'string' ? parseMoney(subtotal) : subtotal;
            const isEligible = subtotalNum >= minAmount;
            
            return (
              <div 
                key={coupon.code} 
                className={`relative overflow-hidden rounded-friendly border p-4 transition-colors ${
                  isEligible ? 'border-joy-200 bg-white shadow-soft' : 'border-border/60 bg-surface-snow opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-joy-100 px-2 py-0.5 text-xs font-bold text-joy-800">
                        <Tag className="h-3 w-3" />
                        {coupon.code}
                      </span>
                      {coupon.type === 'first_order' && (
                        <span className="rounded bg-brand-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand-primary">
                          First Order
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-joy-900">
                      {coupon.description || (
                        coupon.type === 'percentage' 
                          ? `${coupon.value}% off your order` 
                          : `Flat ${formatPrice(coupon.value)} off`
                      )}
                    </p>
                    
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {coupon.minOrderAmount && (
                        <span>Min. spend {formatPrice(coupon.minOrderAmount)}</span>
                      )}
                      {coupon.maxDiscount && (
                        <span>Up to {formatPrice(coupon.maxDiscount)}</span>
                      )}
                    </div>
                    
                    {!isEligible && minAmount > subtotalNum && (
                      <p className="text-xs text-destructive">
                        Add {formatPrice((minAmount - subtotalNum).toString())} more to unlock
                      </p>
                    )}
                  </div>

                  <Button
                    variant={isEligible ? 'default' : 'outline'}
                    size="sm"
                    className={isEligible ? 'bg-spark-500 hover:bg-spark-600' : ''}
                    disabled={!isEligible || isApplying}
                    onClick={() => onApply(coupon.code)}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
