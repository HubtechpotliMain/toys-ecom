'use client';

import { useState } from 'react';
import { Check, Loader2, Tag, X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import type { AppliedCoupon } from '@repo/types';

interface CartCouponFieldProps {
  appliedCoupon: AppliedCoupon | null;
  onApply: (code: string) => void;
  onRemove: () => void;
  isApplying?: boolean;
  requiresAuth?: boolean;
  authLoading?: boolean;
  /** Server-side reason the stored coupon no longer applies (from cart.totals.couponError). */
  serverMessage?: string | null;
  requestError?: string | null;
}

export function CartCouponField({
  appliedCoupon,
  onApply,
  onRemove,
  isApplying,
  requiresAuth = false,
  authLoading = false,
  serverMessage,
  requestError,
}: CartCouponFieldProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (appliedCoupon) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-friendly border border-joy-200 bg-joy-50/50 p-3 text-sm">
        <span className="flex items-center gap-2 font-medium text-joy-800">
          <Check className="h-4 w-4" aria-hidden />
          {appliedCoupon.code} applied
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label="Remove coupon">
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-friendly border border-joy-200 bg-joy-50/50 p-3 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        <span className="text-muted-foreground">Checking available coupons...</span>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="Coupon code"
            className="pl-9"
            aria-label="Coupon code"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={!code.trim() || isApplying}
          onClick={() => {
            if (requiresAuth) {
              setError('Sign in to apply coupons');
              return;
            }
            onApply(code.trim());
          }}
        >
          {isApplying ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
      {!error && (requestError || serverMessage) && (
        <p className="text-xs text-destructive" role="alert" data-testid="coupon-server-message">
          {requestError || serverMessage}
        </p>
      )}
      {requiresAuth && (
        <p className="text-xs text-muted-foreground">Sign in to apply coupon codes at checkout.</p>
      )}
    </div>
  );
}
