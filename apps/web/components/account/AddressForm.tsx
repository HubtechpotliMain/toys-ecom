'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addressSchema, type Address } from '@repo/types';
import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { accountApi } from '@/lib/api';
import { IndiaStateCityFields } from '@/components/shared/IndiaStateCityFields';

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
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Address>({
    resolver: zodResolver(addressSchema),
    defaultValues: address ?? { country: 'IN' },
  });

  const state = watch('state');
  const city = watch('city');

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
          <Input
            id="phone"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={10}
            autoComplete="tel"
            placeholder="10-digit mobile number"
            {...register('phone')}
          />
          {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="postalCode">PIN code</Label>
          <Input
            id="postalCode"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="postal-code"
            placeholder="6-digit PIN code"
            {...register('postalCode')}
          />
          {errors.postalCode && <p className="text-sm text-destructive">{errors.postalCode.message}</p>}
        </div>
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="line1">Address line 1</Label>
          <Input id="line1" {...register('line1')} />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="line2">Address line 2</Label>
          <Input id="line2" {...register('line2')} />
        </div>
        <IndiaStateCityFields
          state={state ?? ''}
          city={city ?? ''}
          onStateChange={(v) => setValue('state', v, { shouldValidate: true, shouldDirty: true })}
          onCityChange={(v) => setValue('city', v, { shouldValidate: true, shouldDirty: true })}
          stateError={errors.state?.message}
          cityError={errors.city?.message}
          stateId="address-form-state"
          cityId="address-form-city"
        />
      </div>
      {error && (
        <p className="rounded-lg bg-ember-600/10 px-3 py-2 text-sm text-ember-700" role="alert">
          {error}
        </p>
      )}
      {/* Save first and full-width on a phone, side by side from `sm`: a
          thumb reaches the bottom of the screen, and the primary action
          should be what is under it. */}
      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
        <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
          {isSubmitting ? 'Saving…' : 'Save address'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} className="w-full sm:w-auto">
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
