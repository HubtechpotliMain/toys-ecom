import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Address, CheckoutStep, CheckoutValidation, PaymentMethod } from '@repo/types';

interface CheckoutState {
  step: CheckoutStep;
  idempotencyKey: string;
  orderId: string | null;
  shippingAddress: Partial<Address> | null;
  billingAddress: Partial<Address> | null;
  billingSameAsShipping: boolean;
  guestEmail: string;
  pincode: string;
  paymentMethod: PaymentMethod;
  couponCode: string;
  giftWrap: boolean;
  giftMessage: string;
  notes: string;
  validation: CheckoutValidation | null;
  buyNowVariantId: string | null;
  buyNowQuantity: number | null;
  setBuyNow: (variantId: string | null, quantity: number | null) => void;
  setStep: (step: CheckoutStep) => void;
  setShippingAddress: (address: Partial<Address>) => void;
  setBillingAddress: (address: Partial<Address>) => void;
  setGuestEmail: (email: string) => void;
  setPincode: (pincode: string) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setCouponCode: (code: string) => void;
  setGiftOptions: (opts: { giftWrap?: boolean; giftMessage?: string; notes?: string }) => void;
  setValidation: (validation: CheckoutValidation | null) => void;
  setOrderId: (orderId: string | null) => void;
  reset: () => void;
}

function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return '00000000-0000-4000-8000-000000000000';
}

const initialState = {
  step: 'address' as CheckoutStep,
  idempotencyKey: newIdempotencyKey(),
  orderId: null as string | null,
  shippingAddress: null as Partial<Address> | null,
  billingAddress: null as Partial<Address> | null,
  billingSameAsShipping: true,
  guestEmail: '',
  pincode: '',
  paymentMethod: 'online' as PaymentMethod,
  couponCode: '',
  giftWrap: false,
  giftMessage: '',
  notes: '',
  validation: null as CheckoutValidation | null,
  buyNowVariantId: null as string | null,
  buyNowQuantity: null as number | null,
};

export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set) => ({
      ...initialState,
      setBuyNow: (buyNowVariantId, buyNowQuantity) => set({ buyNowVariantId, buyNowQuantity }),
      setStep: (step) => set({ step }),
      setShippingAddress: (shippingAddress) => set({ shippingAddress }),
      setBillingAddress: (billingAddress) => set({ billingAddress }),
      setGuestEmail: (guestEmail) => set({ guestEmail }),
      setPincode: (pincode) => set({ pincode }),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setCouponCode: (couponCode) => set({ couponCode }),
      setGiftOptions: (opts) => set((s) => ({ ...s, ...opts })),
      setValidation: (validation) => set({ validation }),
      setOrderId: (orderId) => set({ orderId }),
      reset: () => set({ ...initialState, idempotencyKey: newIdempotencyKey() }),
    }),
    {
      name: 'toy-checkout',
      partialize: (s) => ({
        step: s.step,
        idempotencyKey: s.idempotencyKey,
        orderId: s.orderId,
        shippingAddress: s.shippingAddress,
        billingAddress: s.billingAddress,
        billingSameAsShipping: s.billingSameAsShipping,
        guestEmail: s.guestEmail,
        pincode: s.pincode,
        paymentMethod: s.paymentMethod,
        couponCode: s.couponCode,
        giftWrap: s.giftWrap,
        giftMessage: s.giftMessage,
        notes: s.notes,
      }),
    },
  ),
);
