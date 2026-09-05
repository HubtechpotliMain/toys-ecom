import { create } from 'zustand';
import { kv } from '@/core/storage/mmkv';
import { uuidV4 } from '@/core/utils/ids';
import type { AddressEntity } from '@/core/api/types';

const KEY = 'kj.checkout.draft.v1';

export interface CheckoutDraft {
  /** One key per checkout attempt — regenerated only after an order exists or the draft is reset. */
  idempotencyKey: string;
  addressId: string | null;
  /** Guest checkout keeps the typed address locally (never a card, never a secret). */
  guestAddress: (Omit<AddressEntity, 'id' | 'isDefault'> & { email: string }) | null;
  guestEmail: string | null;
  paymentMethod: 'online' | 'cod';
  giftWrap: boolean;
  giftMessage: string;
  notes: string;
  buyNow: { variantId: string; quantity: number } | null;
  /** Set once an order row exists; the app resumes from verify on restart. */
  orderId: string | null;
  orderNumber: string | null;
  createdAt: number;
}

interface CheckoutState extends CheckoutDraft {
  update: (patch: Partial<CheckoutDraft>) => void;
  startBuyNow: (variantId: string, quantity: number) => void;
  markOrderCreated: (orderId: string, orderNumber: string) => void;
  reset: () => void;
}

function fresh(): CheckoutDraft {
  return {
    idempotencyKey: uuidV4(),
    addressId: null,
    guestAddress: null,
    guestEmail: null,
    paymentMethod: 'online',
    giftWrap: false,
    giftMessage: '',
    notes: '',
    buyNow: null,
    orderId: null,
    orderNumber: null,
    createdAt: Date.now(),
  };
}

const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;

function load(): CheckoutDraft {
  const saved = kv.getJson<CheckoutDraft>(KEY);
  if (saved && Date.now() - saved.createdAt < DRAFT_TTL_MS) return saved;
  return fresh();
}

function persist(d: CheckoutDraft) {
  kv.setJson(KEY, d);
}

const pick = (s: CheckoutState): CheckoutDraft => ({
  idempotencyKey: s.idempotencyKey,
  addressId: s.addressId,
  guestAddress: s.guestAddress,
  guestEmail: s.guestEmail,
  paymentMethod: s.paymentMethod,
  giftWrap: s.giftWrap,
  giftMessage: s.giftMessage,
  notes: s.notes,
  buyNow: s.buyNow,
  orderId: s.orderId,
  orderNumber: s.orderNumber,
  createdAt: s.createdAt,
});

/**
 * Transient checkout state (docs §2 "client state"). Persisted so that an app
 * killed mid-payment resumes at verification instead of creating a new order.
 */
export const useCheckoutStore = create<CheckoutState>((set, get) => ({
  ...load(),
  update: (patch) => {
    set(patch);
    persist(pick(get()));
  },
  startBuyNow: (variantId, quantity) => {
    const next = { ...fresh(), buyNow: { variantId, quantity } };
    set(next);
    persist(next);
  },
  markOrderCreated: (orderId, orderNumber) => {
    set({ orderId, orderNumber });
    persist(pick(get()));
  },
  reset: () => {
    const next = fresh();
    set(next);
    persist(next);
  },
}));
