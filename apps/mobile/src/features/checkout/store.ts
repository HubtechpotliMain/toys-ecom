import { create } from 'zustand';
import { kv } from '@/core/storage/mmkv';
import { uuidV4 } from '@/core/utils/ids';
import type { AddressEntity } from '@/core/api/types';

const KEY = 'kj.checkout.draft.v2';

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
  /**
   * Set once an order row exists. While set, the checkout screen is in
   * "pay for this order" mode: address/coupon/gift inputs are locked (the
   * order's totals are fixed server-side) and the app resumes here after a
   * cold start instead of creating a second order.
   */
  orderId: string | null;
  orderNumber: string | null;
  /** Server total of the pending order, for display only. */
  orderTotal: string | null;
  orderItemCount: number | null;
  createdAt: number;
}

interface CheckoutState extends CheckoutDraft {
  update: (patch: Partial<CheckoutDraft>) => void;
  startBuyNow: (variantId: string, quantity: number) => void;
  markOrderCreated: (orderId: string, orderNumber: string, meta?: { total?: string | null; itemCount?: number | null }) => void;
  /** Forget the pending order and start a fresh attempt (new idempotency key). */
  abandonOrder: () => void;
  reset: () => void;
}

/** Fields that change what an order would contain; editing one after an order exists abandons that order. */
const ORDER_FIELDS: (keyof CheckoutDraft)[] = ['addressId', 'guestAddress', 'guestEmail', 'giftWrap', 'giftMessage', 'notes', 'buyNow'];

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
    orderTotal: null,
    orderItemCount: null,
    createdAt: Date.now(),
  };
}

const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;

function load(): CheckoutDraft {
  const saved = kv.getJson<Partial<CheckoutDraft>>(KEY);
  if (saved && typeof saved.createdAt === 'number' && Date.now() - saved.createdAt < DRAFT_TTL_MS && typeof saved.idempotencyKey === 'string') {
    return { ...fresh(), ...saved };
  }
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
  orderTotal: s.orderTotal,
  orderItemCount: s.orderItemCount,
  createdAt: s.createdAt,
});

const abandoned = (): Partial<CheckoutDraft> => ({ orderId: null, orderNumber: null, orderTotal: null, orderItemCount: null, idempotencyKey: uuidV4() });

/**
 * Transient checkout state (docs §2 "client state"). Persisted so that an app
 * killed mid-payment resumes at verification instead of creating a new order.
 */
export const useCheckoutStore = create<CheckoutState>((set, get) => ({
  ...load(),
  update: (patch) => {
    const current = get();
    const touchesOrder = current.orderId && ORDER_FIELDS.some((k) => k in patch && patch[k] !== current[k]);
    set(touchesOrder ? { ...abandoned(), ...patch } : patch);
    persist(pick(get()));
  },
  startBuyNow: (variantId, quantity) => {
    const next = { ...fresh(), buyNow: { variantId, quantity } };
    set(next);
    persist(next);
  },
  markOrderCreated: (orderId, orderNumber, meta) => {
    set({ orderId, orderNumber, orderTotal: meta?.total ?? null, orderItemCount: meta?.itemCount ?? null });
    persist(pick(get()));
  },
  abandonOrder: () => {
    set(abandoned());
    persist(pick(get()));
  },
  reset: () => {
    const next = fresh();
    set(next);
    persist(next);
  },
}));
