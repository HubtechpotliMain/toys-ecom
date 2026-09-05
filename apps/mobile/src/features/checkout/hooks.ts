import { useQuery } from '@tanstack/react-query';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { checkoutApi, type ValidateInput } from './api';

/**
 * Re-prices the cart for the chosen address/coupon/gift options. Runs on
 * every change and right before Pay, so the summary the shopper sees is the
 * server's number, never a client calculation.
 */
export function useCheckoutValidation(input: ValidateInput | null) {
  return useQuery({
    queryKey: qk.checkout.validate((input ?? {}) as Record<string, unknown>),
    queryFn: ({ signal }) => checkoutApi.validate(input as ValidateInput, signal),
    enabled: Boolean(input?.shippingAddress?.postalCode),
    staleTime: STALE.none,
    retry: false,
    placeholderData: (prev) => prev,
  });
}

export function usePincode(pin: string) {
  const valid = /^[1-9]\d{5}$/.test(pin);
  return useQuery({
    queryKey: qk.checkout.pincode(pin),
    queryFn: ({ signal }) => checkoutApi.pincode(pin, signal),
    enabled: valid,
    staleTime: STALE.day,
    retry: false,
  });
}
