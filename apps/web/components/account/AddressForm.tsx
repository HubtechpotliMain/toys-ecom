'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addressSchema, type Address } from '@repo/types';
import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { accountApi } from '@/lib/api';

interface AddressFormProps {
  address?: Address;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function AddressForm({ address, onSuccess, onCancel }: AddressFormProps) {
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Address>({
    resolver: zodResolver(addressSchema),
    defaultValues: address ?? { country: 'IN' },
  });

  const onSubmit = async (data: Address) => {
    setError(null);
    // The backend's AddressDto is a strict allow-list with forbidNonWhitelisted — but
    // react-hook-form's defaultValues (set to the existing `address`, which carries
    // `id`/`isDefault` from the API response) end up in `data` even though only a
    // subset of fields is registered as an input. Sending those through 400'd silently,
    // so editing an existing address never actually saved.
    const payload = {
      fullName: data.fullName,
      phone: data.phone,
      line1: data.line1,
      line2: data.line2 || undefined,
      city: data.city,
      state: data.state,
      postalCode: data.postalCode,
      country: data.country || 'IN',
      isDefault: address?.isDefault,
    };
    // Auth is via HttpOnly cookie attached by /api/proxy server-side — pass '' as the
    // client-side "token" is never readable from JS.
    try {
      if (address?.id) {
        await accountApi.updateAddress(address.id, payload, '');
      } else {
        await accountApi.createAddress(payload, '');
      }
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save address');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" {...register('fullName')} />
          {errors.fullName && <p className="text-sm text-destructive">{errors.fullName.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" {...register('phone')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="postalCode">PIN code</Label>
          <Input
            id="postalCode"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="postal-code"
            {...register('postalCode')}
          />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="line1">Address line 1</Label>
          <Input id="line1" {...register('line1')} />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="line2">Address line 2</Label>
          <Input id="line2" {...register('line2')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input id="city" {...register('city')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="state">State</Label>
          <Input id="state" {...register('state')} />
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Save address'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
