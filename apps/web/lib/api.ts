import { apiFetch, type FetchOptions } from './api-client';
import type {
  SearchView,
  CardView,
  ProductDetail,
  ProductFilter,
  Cart,
  AddToCartInput,
  OrderSummary,
  OrderDetail,
  GuestOrderTracking,
  CreateOrderInput,
  CheckoutValidateInput,
  CheckoutValidation,
  PaymentSessionResponse,
  PaymentVerifyResponse,
  PincodeLookup,
  RegisterInput,
  LoginInput,
  AuthTokens,
  AuthUser,
  Address,
  Category,
  CategoryDetail,
  CategoryNode,
  Brand,
  Collection,
  HomepageData,
  BlogPost,
  BlogDetail,
  Faq,
  CmsPage,
  WishlistItem,
  CompareItem,
  CartTotals,
  SavedCartItem,
  UserProfile,
  SearchResult,
  AutocompleteResult,
  SearchEventPayload,
  SearchFilters,
  SearchSuggestion,
  DiscoveryNavTree,
  HeaderCategoryNavigationPayload,
  DiscoveryDimensionNavItem,
  DiscoveryLandingPayload,
  StorefrontPdpResponse,
  ProductReviewItem,
  BrandDetail,
  PaginatedOrders,
  AccountDashboard,
  CustomerPreferences,
  ReturnSummary,
  ReturnDetail,
  ReturnEligibility,
  CreateReturnInput,
  RefundSummary,
  LoyaltyBalance,
  LoyaltyTransaction,
} from './api-types';

async function withAuth<T>(
  fn: (token: string | null, guestId: string | null) => Promise<T>,
  token?: string | null,
  guestId?: string | null,
): Promise<T> {
  return fn(token ?? null, guestId ?? null);
}

export const catalogApi = {
  getHomepage: () => apiFetch<HomepageData>('/homepage', { next: { revalidate: 60, tags: ['homepage'] } }),
  getHomepageCategories: () => apiFetch<import('./api-types').ShopByCategoryPayload>('/homepage/categories', { next: { revalidate: 60, tags: ['homepage'] } }),
  getHeaderCategoryNavigation: () => apiFetch<HeaderCategoryNavigationPayload>('/homepage/header-category-navigation', { next: { revalidate: 60, tags: ['header-category-navigation'] } }),

  getProducts: (filters?: ProductFilter & { featured?: boolean }, token?: string | null) =>
    apiFetch<SearchView[]>('/products', { params: filters as Record<string, string | number | boolean | undefined>, token }),

  /**
   * Product detail. Deliberately anonymous.
   *
   * This used to forward the caller's token and guest id, and api-client sets
   * an X-Guest-Id header whenever one is present. Next derives the Data Cache
   * key from the fetch URL *and its options, headers included*, and middleware
   * mints a fresh guest_<uuid> per visitor — so the entry was keyed per visitor
   * per product and the revalidate window below could never be shared, while
   * the cache grew one entry per visitor per product.
   *
   * Nothing rendered needed them: the response's only per-visitor field is
   * `recentlyViewed`, and the product page never reads it. Dropping them makes
   * the payload genuinely shareable, which is also what lets the API's own
   * public s-maxage apply.
   */
  getProduct: (slug: string) =>
    apiFetch<StorefrontPdpResponse>(`/products/${slug}`, {
      next: { revalidate: 300, tags: ['product', `product:${slug}`] },
    }),

  /**
   * Counts one product page view. Called from the browser only: the page is
   * served from cache, so the server render must not be what counts a view.
   * Fire-and-forget; survives navigation (keepalive).
   */
  recordView: (slug: string) =>
    apiFetch<void>(`/products/${encodeURIComponent(slug)}/view`, { method: 'POST', keepalive: true }).catch(
      () => null,
    ),

  getCategories: () =>
    apiFetch<Category[]>('/categories', {
      next: { revalidate: 300, tags: ['taxonomy', 'categories'] },
    }),
  getCategoryTree: (options?: FetchOptions) => apiFetch<CategoryNode[]>('/categories/tree', options),

  /** slug -> Google Product Category path, maintained server-side (apps/api google-product-taxonomy.ts) */
  getGoogleProductTaxonomy: () => apiFetch<Record<string, string>>('/catalog/google-product-taxonomy'),

  getCategory: (slug: string, filters?: ProductFilter & { page?: number; subcategory?: string }) =>
    apiFetch<CategoryDetail>(`/categories/${slug}`, {
      params: filters as Record<string, string | number | undefined>,
      next: { revalidate: 300, tags: ['category', `category:${slug}`] },
    }),

  getBrands: () =>
    apiFetch<Brand[]>('/brands', { next: { revalidate: 3600, tags: ['taxonomy', 'brands'] } }),

  getCollections: () =>
    apiFetch<Collection[]>('/collections', {
      next: { revalidate: 300, tags: ['taxonomy', 'collections'] },
    }),

  getCollection: (slug: string, filters?: ProductFilter) =>
    apiFetch<Collection>(`/collections/${slug}`, {
      params: filters as Record<string, string | number | undefined>,
      // Mirrors the API's own 60s cache for this response.
      next: { revalidate: 60, tags: ['collection', `collection:${slug}`] },
    }),

  search: (q: string, filters?: SearchFilters) =>
    apiFetch<SearchResult>('/search', {
      params: { q, ...filters } as Record<string, string | number | boolean | undefined>,
    }),

  getBrand: (slug: string) =>
    apiFetch<BrandDetail>(`/brands/${slug}`, { next: { revalidate: 60, tags: ['brand', `brand:${slug}`] } }),
};

export const searchApi = {
  /**
   * `guestId`: pass it on a server render so the API can tell visitors apart
   * (staged rollouts, and tying a search to a visit). Browser calls go through
   * the proxy, which adds it itself.
   */
  search: (q: string, filters?: SearchFilters, opts?: { guestId?: string | null }) =>
    apiFetch<SearchResult>('/search', {
      params: { q, ...filters } as Record<string, string | number | boolean | undefined>,
      guestId: opts?.guestId ?? undefined,
    }),

  /** Header dropdown. Not logged as a search; abortable. */
  autocomplete: (q: string, signal?: AbortSignal) =>
    apiFetch<AutocompleteResult>('/search/autocomplete', { params: { q }, signal }),

  /** Search funnel analytics. Fire-and-forget; survives navigation (keepalive). */
  event: (payload: SearchEventPayload) =>
    apiFetch<{ tracked: boolean }>('/search/events', { method: 'POST', body: payload, keepalive: true }).catch(
      () => null,
    ),

  suggestions: (q: string, limit = 8) =>
    apiFetch<{ suggestions: SearchSuggestion[]; trending: string[] }>('/search/suggestions', {
      params: { q, limit },
    }),

  trending: (limit = 10) =>
    apiFetch<{ trending: string[] }>('/search/trending', { params: { limit } }),

  trackClick: (query: string) =>
    apiFetch<null>('/search/click', { method: 'POST', body: { query } }),

  health: () => apiFetch<{ ok: boolean; latencyMs?: number }>('/search/health'),
};

export const discoveryApi = {
  getNav: () =>
    apiFetch<DiscoveryNavTree>('/discovery', { next: { revalidate: 300, tags: ['taxonomy', 'discovery'] } }),

  /**
   * Dimension lists (age bands, interests…) are taxonomy: they change when an
   * admin edits them, not per request. Without a revalidate window this was a
   * `no-store` fetch, so every category render paid a fresh cross-region call
   * for the same eight age bands.
   */
  getByType: (type: string) =>
    apiFetch<DiscoveryDimensionNavItem[]>(`/discovery/${type}`, {
      next: { revalidate: 300, tags: ['taxonomy', 'discovery', `discovery:${type}`] },
    }),

  getLanding: (type: string, slug: string, page = 1, filters?: ProductFilter & { brand?: string }) =>
    apiFetch<DiscoveryLandingPayload>(`/discovery/${type}/${slug}`, {
      params: { page, limit: 24, ...filters } as Record<string, string | number | undefined>,
    }),

  getProducts: (
    type: string,
    slug: string,
    filters?: ProductFilter & { brand?: string; page?: number },
  ) =>
    apiFetch<SearchView[]>(`/discovery/${type}/${slug}/products`, {
      params: filters as Record<string, string | number | undefined>,
    }),
};

export const cartApi = {
  getCart: (token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart', { token: t, guestId: g }),
      token,
      guestId,
    ),

  preview: (
    params?: {
      couponCode?: string;
      pincode?: string;
      giftWrap?: boolean;
      buyNowVariantId?: string;
      buyNowQuantity?: number;
    },
    token?: string | null,
    guestId?: string | null,
  ) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart/preview', { params, token: t, guestId: g }),
      token,
      guestId,
    ),

  addItem: (input: AddToCartInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart/items', { method: 'POST', body: input, token: t, guestId: g }),
      token,
      guestId,
    ),

  updateItem: (itemId: string, quantity: number, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<Cart>(`/cart/items/${itemId}`, {
          method: 'PATCH',
          body: { quantity },
          token: t,
          guestId: g,
        }),
      token,
      guestId,
    ),

  removeItem: (itemId: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<Cart>(`/cart/items/${itemId}`, { method: 'DELETE', token: t, guestId: g }),
      token,
      guestId,
    ),

  saveForLater: (itemId: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>(`/cart/items/${itemId}/save`, { method: 'POST', token: t, guestId: g }),
      token,
      guestId,
    ),

  restoreSaved: (savedId: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>(`/cart/saved/${savedId}/restore`, { method: 'POST', token: t, guestId: g }),
      token,
      guestId,
    ),

  removeSaved: (savedId: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>(`/cart/saved/${savedId}`, { method: 'DELETE', token: t, guestId: g }),
      token,
      guestId,
    ),

  applyCoupon: (code: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart/coupon', { method: 'POST', body: { code }, token: t, guestId: g }),
      token,
      guestId,
    ),

  removeCoupon: (token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart/coupon', { method: 'DELETE', token: t, guestId: g }),
      token,
      guestId,
    ),

  updateMeta: (data: { giftMessage?: string; specialInstructions?: string; giftWrap?: boolean }, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart/meta', { method: 'PATCH', body: data, token: t, guestId: g }),
      token,
      guestId,
    ),

  merge: (guestId: string, token: string) =>
    apiFetch<Cart>('/cart/merge', { method: 'POST', body: { guestId }, token }),
};

export const authApi = {
  register: (input: RegisterInput) =>
    apiFetch<{ user: AuthUser; tokens: AuthTokens }>('/auth/register', {
      method: 'POST',
      body: input,
    }),

  login: (input: LoginInput) =>
    apiFetch<{ user: AuthUser; tokens: AuthTokens }>('/auth/login', {
      method: 'POST',
      body: input,
    }),

  logout: (token: string) =>
    apiFetch<null>('/auth/logout', { method: 'POST', token }),

  forgotPassword: (data: { email?: string; phone?: string }) =>
    apiFetch<{ message: string }>('/auth/forgot-password', { method: 'POST', body: data }),

  resetPassword: (token: string, password: string) =>
    apiFetch<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password } }),

  verifyEmail: (token: string) =>
    apiFetch<{ message: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`),

  changePassword: (data: { currentPassword: string; newPassword: string }, token: string) =>
    apiFetch<{ message: string }>('/auth/change-password', { method: 'POST', body: data, token }),

  getSessions: (token: string) =>
    apiFetch<
      Array<{
        id: string;
        ipAddress: string | null;
        userAgent: string | null;
        lastActiveAt: string;
        expiresAt: string;
      }>
    >('/auth/sessions', { token }),

  revokeSession: (sessionId: string, token: string) =>
    apiFetch<{ message: string }>(`/auth/sessions/${sessionId}`, { method: 'DELETE', token }),

  me: (token: string) => apiFetch<AuthUser>('/users/me', { token }),

  refresh: () =>
    apiFetch<AuthTokens>('/auth/refresh', {
      method: 'POST',
      body: {},
    }),
};

export const checkoutApi = {
  validate: (input: CheckoutValidateInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<CheckoutValidation>('/checkout/validate', { method: 'POST', body: input, token: t, guestId: g }),
      token,
      guestId,
    ),

  createOrder: (input: CreateOrderInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<OrderDetail>('/checkout/orders', { method: 'POST', body: input, token: t, guestId: g }),
      token,
      guestId,
    ),

  orderStatus: (orderId: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<{ status: string; paymentStatus: string; orderId: string; orderNumber: string }>(
        `/checkout/orders/${orderId}/status`,
        { token: t, guestId: g },
      ),
      token,
      guestId,
    ),

  confirmCod: (orderId: string, guestPhone?: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<OrderDetail>(`/checkout/orders/${orderId}/confirm-cod`, {
          method: 'POST',
          body: { guestPhone },
          token: t,
          guestId: g,
        }),
      token,
      guestId,
    ),

  pincodeLookup: (pin: string) => apiFetch<PincodeLookup>(`/checkout/pincode/${pin}`),
};

export const paymentApi = {
  /**
   * Deliberately sends ONLY `guestPhone`.
   *
   * The API's SessionDto whitelists that single field and the global
   * ValidationPipe runs with `forbidNonWhitelisted: true`, so the
   * `buyNowVariantId` / `buyNowQuantity` this used to attach made every Buy
   * Now payment fail with a bare "Validation failed" the moment the shopper
   * pressed Pay. They are not merely unused server-side, they are refused on
   * purpose: the amount charged comes solely from the stored order row, so no
   * cart/pricing input may travel with the session request.
   */
  createSession: (orderId: string, guestPhone?: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<PaymentSessionResponse>(`/payments/session/${orderId}`, {
          method: 'POST',
          body: guestPhone ? { guestPhone } : {},
          token: t,
          guestId: g,
        }),
      token,
      guestId,
    ),

  verify: (orderId: string, guestPhone?: string, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<PaymentVerifyResponse>(`/payments/verify/${orderId}`, {
          params: guestPhone ? { guestPhone } : undefined,
          token: t,
          guestId: g,
        }),
      token,
      guestId,
    ),
};

export const orderApi = {
  getOrders: (
    token: string,
    params?: { page?: number; limit?: number; status?: string; search?: string; sort?: 'newest' | 'oldest' },
  ) => apiFetch<OrderSummary[]>('/orders', { token, params }),

  // Private and always fresh: never served from a browser or edge cache.
  getOrder: (id: string, token: string) => apiFetch<OrderDetail>(`/orders/${id}`, { token, cache: 'no-store' }),

  cancelOrder: (id: string, reason: string | undefined, token: string) =>
    apiFetch<OrderDetail>(`/orders/${id}/cancel`, { method: 'POST', body: { reason }, token }),

  reorder: (id: string, token: string) =>
    apiFetch<{ message: string; itemCount: number }>(`/orders/${id}/reorder`, { method: 'POST', token }),

  /** Public, unauthenticated lookup for the logged-out /track-order flow —
   * see OrdersService.trackGuestOrder. No token/cookie needed. */
  trackGuest: (orderNumber: string, contact: string) =>
    apiFetch<GuestOrderTracking>('/orders/track', { method: 'POST', body: { orderNumber, contact } }),

  createOrder: (input: CreateOrderInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<OrderDetail>('/orders', { method: 'POST', body: input, token: t, guestId: g }),
      token,
      guestId,
    ),

  validateCheckout: (input: CheckoutValidateInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<CheckoutValidation>('/orders/checkout/validate', {
          method: 'POST',
          body: input,
          token: t,
          guestId: g,
        }),
      token,
      guestId,
    ),
};

export const accountApi = {
  getProfile: (token: string) => apiFetch<UserProfile>('/users/me', { token }),

  getDashboard: (token: string) => apiFetch<AccountDashboard>('/users/me/dashboard', { token }),

  getPreferences: (token: string) => apiFetch<CustomerPreferences>('/users/me/preferences', { token }),

  updatePreferences: (data: Partial<CustomerPreferences>, token: string) =>
    apiFetch<CustomerPreferences>('/users/me/preferences', { method: 'PATCH', body: data, token }),

  deactivate: (token: string) =>
    apiFetch<{ message: string }>('/users/me/deactivate', { method: 'POST', token }),

  requestDelete: (token: string) =>
    apiFetch<{ message: string }>('/users/me/delete-request', { method: 'POST', token }),

  updateProfile: (data: Partial<Pick<UserProfile, 'firstName' | 'lastName' | 'phone' | 'avatarUrl'>>, token: string) =>
    apiFetch<UserProfile>('/users/me', { method: 'PATCH', body: data, token }),

  getAddresses: (token: string) => apiFetch<Address[]>('/users/me/addresses', { token }),

  createAddress: (address: Address, token: string) =>
    apiFetch<Address>('/users/me/addresses', { method: 'POST', body: address, token }),

  updateAddress: (id: string, address: Partial<Address>, token: string) =>
    apiFetch<Address>(`/users/me/addresses/${id}`, { method: 'PATCH', body: address, token }),

  deleteAddress: (id: string, token: string) =>
    apiFetch<null>(`/users/me/addresses/${id}`, { method: 'DELETE', token }),
};

export const returnsApi = {
  list: (token: string, params?: { page?: number; limit?: number }) =>
    apiFetch<ReturnSummary[]>('/returns', { token, params }),

  get: (id: string, token: string) => apiFetch<ReturnDetail>(`/returns/${id}`, { token }),

  eligibility: (orderId: string, token: string) =>
    apiFetch<ReturnEligibility>(`/returns/eligibility/${orderId}`, { token }),

  create: (input: CreateReturnInput, token: string) =>
    apiFetch<ReturnDetail>('/returns', { method: 'POST', body: input, token }),

  cancel: (id: string, token: string) =>
    apiFetch<{ message: string }>(`/returns/${id}/cancel`, { method: 'POST', token }),
};

export const refundsApi = {
  list: (token: string, params?: { page?: number; limit?: number }) =>
    apiFetch<RefundSummary[]>('/refunds', { token, params }),

  get: (id: string, token: string) => apiFetch<RefundSummary>(`/refunds/${id}`, { token }),
};

export const loyaltyApi = {
  balance: (token: string) => apiFetch<LoyaltyBalance>('/loyalty/balance', { token }),

  transactions: (token: string, params?: { page?: number; limit?: number }) =>
    apiFetch<LoyaltyTransaction[]>('/loyalty/transactions', { token, params }),
};

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  status: string;
  createdAt: string;
}

export const supportApi = {
  listTickets: (token: string) => apiFetch<SupportTicket[]>('/support/tickets', { token }),

  getTicket: (id: string, token: string) =>
    apiFetch<SupportTicket & { messages: Array<{ message: string; senderType: string; createdAt: string }> }>(
      `/support/tickets/${id}`,
      { token },
    ),

  createTicket: (data: { email: string; subject: string; message: string }, token?: string) =>
    apiFetch<SupportTicket>('/support/tickets', { method: 'POST', body: data, token }),

  reply: (id: string, message: string, token: string) =>
    apiFetch<null>(`/support/tickets/${id}/messages`, { method: 'POST', body: { message }, token }),
};

export const wishlistApi = {
  getWishlist: (token?: string | null, guestId?: string | null) =>
    apiFetch<WishlistItem[]>('/wishlist', {
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),

  addItem: (variantId: string, token?: string | null, guestId?: string | null) =>
    apiFetch<WishlistItem[]>('/wishlist/items', {
      method: 'POST',
      body: { variantId },
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),

  removeItem: (itemId: string, token?: string | null, guestId?: string | null) =>
    apiFetch<WishlistItem[]>(`/wishlist/items/${itemId}`, {
      method: 'DELETE',
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),

  moveToCart: (itemId: string, token?: string | null, guestId?: string | null) =>
    apiFetch<WishlistItem[]>(`/wishlist/items/${itemId}/move-to-cart`, {
      method: 'POST',
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),

  clear: (token?: string | null, guestId?: string | null) =>
    apiFetch<WishlistItem[]>('/wishlist/clear', {
      method: 'POST',
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),

  merge: (variantIds: string[], token: string, guestId?: string | null) =>
    apiFetch<WishlistItem[]>('/wishlist/merge', {
      method: 'POST',
      body: { variantIds, guestId: guestId ?? undefined },
      token,
      guestId: guestId ?? undefined,
    }),
};

export const pricingApi = {
  validateCoupon: (code: string, subtotal: number, token?: string) =>
    apiFetch<{ code: string; discount: string; type: string }>('/coupons/validate', {
      method: 'POST',
      body: { code, subtotal },
      token,
    }),

  availableCoupons: (token?: string) =>
    apiFetch<Array<{
      code: string;
      description: string | null;
      type: string;
      value: string;
      minOrderAmount: string | null;
      maxDiscount: string | null;
      expiresAt: string | null;
      perUserLimit: number | null;
      usageLimit: number | null;
      usageCount: number;
    }>>('/coupons/available', {
      token,
    }),
};

export const reviewsApi = {
  list: (
    productId: string,
    params?: { page?: number; limit?: number; sort?: string; rating?: number; verified?: boolean; withPhotos?: boolean; search?: string },
    token?: string,
  ) =>
    apiFetch<ProductReviewItem[]>(`/products/${productId}/reviews`, {
      params: params as Record<string, string | number | boolean | undefined>,
      token,
    }),

  mine: (token: string) =>
    apiFetch<Array<{ id: string; productId: string; productName: string; rating: number; status: string; createdAt: string }>>(
      '/reviews/me',
      { token },
    ),

  create: (
    data: { productId: string; rating: number; title?: string; comment: string; imageUrls?: string[]; isAnonymous?: boolean },
    token: string,
  ) => apiFetch<ProductReviewItem>('/reviews', { method: 'POST', body: data, token }),

  update: (id: string, data: { rating?: number; title?: string; comment?: string; imageUrls?: string[] }, token: string) =>
    apiFetch<ProductReviewItem>(`/reviews/${id}`, { method: 'PATCH', body: data, token }),

  remove: (id: string, token: string) =>
    apiFetch<null>(`/reviews/${id}`, { method: 'DELETE', token }),

  vote: (id: string, helpful: boolean, token: string) =>
    apiFetch<null>(`/reviews/${id}/vote`, { method: 'POST', body: { helpful }, token }),

  report: (id: string, reason: string, token: string) =>
    apiFetch<null>(`/reviews/${id}/report`, { method: 'POST', body: { reason }, token }),

  presignImage: (data: { filename: string; contentType: string; size: number }, token: string) =>
    apiFetch<{ uploadUrl: string; publicUrl: string }>('/media/review-presign', { method: 'POST', body: data, token }),
};

export const recommendationsApi = {
  getBlock: (block: string, params?: { productId?: string; limit?: number }, token?: string | null, guestId?: string | null) =>
    apiFetch<{ block: string; products: CardView[] }>(`/recommendations/${block}`, {
      params,
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
};

/** Document 016 — Customer Experience Platform */
export const cxApi = {
  getProfile: (token?: string | null, guestId?: string | null) =>
    apiFetch('/cx/profile', { token: token ?? undefined, guestId: guestId ?? undefined }),
  getHomepage: (token?: string | null, guestId?: string | null) =>
    apiFetch<{
      sections: string[];
      sectionData: Record<string, { products?: CardView[]; enabled?: boolean }>;
      profile: { engagementScore: number; personalizationScore: number; loyaltyTier: string } | null;
    }>('/cx/homepage', { token: token ?? undefined, guestId: guestId ?? undefined }),
  getRecommendations: (
    strategy: string,
    params?: { productId?: string; limit?: number; searchQuery?: string },
    token?: string | null,
    guestId?: string | null,
  ) =>
    apiFetch<{ block: string; products: CardView[]; source?: string }>(
      '/cx/recommendations',
      { params: { strategy, ...params }, token: token ?? undefined, guestId: guestId ?? undefined },
    ),
  trackRecClick: (
    body: { block: string; productId: string; position?: number; surface?: string },
    token?: string | null,
    guestId?: string | null,
  ) =>
    apiFetch('/cx/recommendations/click', {
      method: 'POST',
      body,
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
  trackBrowse: (
    body: { entityType: string; entityId: string; entitySlug?: string; label?: string },
    token?: string | null,
    guestId?: string | null,
  ) =>
    apiFetch('/cx/recent', {
      method: 'POST',
      body,
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
  giftFinder: (
    body: Record<string, string | undefined>,
    token?: string | null,
    guestId?: string | null,
  ) =>
    apiFetch<{
      explanation: string;
      chips: string[];
      products: SearchView[];
      total: number;
      correlationId: string;
    }>('/cx/gift-finder', {
      method: 'POST',
      body,
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
  assistant: (
    body: { message: string; context?: string; intent?: string },
    token?: string | null,
    guestId?: string | null,
  ) =>
    apiFetch<{ reply: string; escalate: boolean; correlationId: string }>('/cx/assistant', {
      method: 'POST',
      body,
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
  getCompare: (token?: string | null, guestId?: string | null) =>
    apiFetch('/cx/compare', { token: token ?? undefined, guestId: guestId ?? undefined }),
  addCompare: (productId: string, token?: string | null, guestId?: string | null) =>
    apiFetch('/cx/compare/items', {
      method: 'POST',
      body: { productId },
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
  smartCollections: () => apiFetch('/cx/smart-collections'),
  smartCollection: (slug: string, token?: string | null, guestId?: string | null) =>
    apiFetch<{ products: SearchView[] }>(`/cx/smart-collections/${slug}`, {
      token: token ?? undefined,
      guestId: guestId ?? undefined,
    }),
};

export interface ProductQuestionItem {
  id: string;
  question: string;
  createdAt: string;
  authorName: string | null;
  answers: Array<{
    answer: string;
    isOfficial: boolean;
    createdAt: string;
    authorName: string | null;
  }>;
}

export const productQaApi = {
  list: (productId: string) => apiFetch<ProductQuestionItem[]>(`/products/${productId}/questions`),

  ask: (productId: string, question: string, token: string) =>
    apiFetch<{ id: string }>(`/products/${productId}/questions`, {
      method: 'POST',
      body: { question },
      token,
    }),
};

export const productAssistantApi = {
  ask: (productId: string, question: string) =>
    apiFetch<{ answer: string }>(`/products/${productId}/assistant`, {
      method: 'POST',
      body: { question },
    }),
};

export const shippingApi = {
  estimate: (pincode: string, weightGrams?: number) =>
    apiFetch<{ pincode: string; serviceable: boolean; estimatedDays: number | null; deliveryDate: string | null; source: string | null; weightGrams: number }>(
      '/shipping/estimate',
      { params: { pincode, weight: weightGrams } },
    ),
};

export const cmsApi = {
  // Tagged so the admin's publish/unpublish can push the change through
  // immediately via revalidateTag, instead of waiting out the route's ISR
  // window. Policies and pages were already tagged; blogs were not.
  getBlogs: () => apiFetch<BlogPost[]>('/blogs', { next: { revalidate: 60, tags: ['blogs'] } }),

  getBlog: (slug: string) =>
    apiFetch<BlogDetail>(`/blogs/${slug}`, {
      next: { revalidate: 60, tags: ['blogs', `cms-blog-${slug}`] },
    }),

  getPolicies: () => apiFetch<import('./api-types').PolicySummary[]>('/cms/policies', { next: { revalidate: 300, tags: ['policies'] } }),

  /** Published CMS pages (slug + timestamps) — used by the sitemap. */
  getPages: () =>
    apiFetch<Array<{ id: string; slug: string; title: string; pageType?: string; updatedAt?: string | null }>>('/cms/pages', {
      next: { revalidate: 300, tags: ['pages'] },
    }),

  getPolicy: (slug: string, opts?: { next?: { revalidate?: number; tags?: string[] } }) =>
    apiFetch<import('./api-types').PolicyDetail>(`/cms/policies/${slug}`, { ...opts }),

  getPublishedPages: () =>
    apiFetch<Array<{ id: string; slug: string }>>('/cms/pages', { next: { revalidate: 300, tags: ['cms-pages'] } }),

  getFaqs: () => apiFetch<Faq[]>('/faqs'),

  getPage: (slug: string, params?: { locale?: string; segments?: string; device?: string }, opts?: { next?: { revalidate?: number; tags?: string[] } }) =>
    apiFetch<CmsPage>(`/cms/pages/${slug}`, { params, ...opts }),

  getCmsHomepage: (params?: { segments?: string; device?: string }) =>
    apiFetch<CmsPage | null>('/cms/homepage', { params, next: { revalidate: 60, tags: ['homepage', 'cms-homepage'] } }),

  getHomepageBanners: (params?: { device?: string }) =>
    apiFetch<import('@repo/types').HomepageBannersPayload>('/homepage/banners', { params, next: { revalidate: 60, tags: ['homepage', 'banners'] } }),

  getAnnouncementBar: () =>
    apiFetch<import('@repo/types').AnnouncementItem[]>('/homepage/announcement-bar', { next: { revalidate: 60, tags: ['homepage', 'announcement-bar'] } }),

  getPreview: (token: string) => apiFetch<CmsPage>(`/cms/preview/${token}`),

  // Rendered by SiteChrome on every page. This was the one call in that layout
  // without a revalidate window, so api-client sent it as `cache: 'no-store'`
  // and every dynamically rendered page (category listings, account, cart)
  // paid a live API round-trip for header/footer config that changes rarely.
  // Tagged `cms` so the existing /api/revalidate default sweep clears it.
  getSiteChrome: () =>
    apiFetch<import('@repo/types').SiteChromeConfig>('/cms/site-chrome', {
      next: { revalidate: 60, tags: ['cms', 'site-chrome'] },
    }),

  /** Public store settings (free-delivery threshold among them). 60s-cached. */
  getPublicSettings: () =>
    apiFetch<Record<string, string>>('/settings/public', {
      next: { revalidate: 60, tags: ['settings'] },
    }),

  trackEvent: (data: Record<string, unknown>) =>
    apiFetch<null>('/cms/events', { method: 'POST', body: data }),

  submitContact: (data: { name: string; email: string; subject: string; message: string }) =>
    apiFetch<null>('/contact', { method: 'POST', body: data }),

  subscribeNewsletter: (email: string) =>
    apiFetch<null>('/cms/newsletter', { method: 'POST', body: { email } }),
};

export const contentApi = {
  getSections: (placement = 'homepage') =>
    apiFetch<import('@repo/types').ContentSectionDto[]>('/content/sections', {
      params: { placement },
      next: { revalidate: 60, tags: ['content-sections', `content-sections-${placement}`] },
    }),

  getAgeGroups: () =>
    apiFetch<import('@repo/types').AgeGroupDto[]>('/content/age-groups', {
      next: { revalidate: 300, tags: ['age-groups'] },
    }),

  getAgeGroup: (slug: string) =>
    apiFetch<import('@repo/types').AgeGroupDto>(`/content/age-groups/${slug}`, {
      next: { revalidate: 300, tags: ['age-groups', `age-group-${slug}`] },
    }),
};

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  linkUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  data: NotificationItem[];
  meta: { page: number; limit: number; total: number; unreadCount: number; hasMore: boolean };
}

export const notificationsApi = {
  list: (token: string, params?: { page?: number; limit?: number; type?: string; search?: string }) =>
    apiFetch<NotificationItem[]>('/notifications', { token, params }),

  unreadCount: (token: string) =>
    apiFetch<{ unreadCount: number }>('/notifications/unread-count', { token }),

  markRead: (id: string, token: string) =>
    apiFetch<null>(`/notifications/${id}/read`, { method: 'PATCH', token }),

  markAllRead: (token: string) =>
    apiFetch<null>('/notifications/read-all', { method: 'PATCH', token }),

  delete: (id: string, token: string) =>
    apiFetch<null>(`/notifications/${id}`, { method: 'DELETE', token }),

  deleteAll: (token: string) =>
    apiFetch<null>('/notifications', { method: 'DELETE', token }),
};

// ─── SEO (public) ─────────────────────────────────────────────────────────────

export interface ResolvedRedirect {
  fromPath: string;
  toPath: string;
  statusCode: number;
  isActive?: boolean;
}

export interface SeoFaq {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
}

export const seoApi = {
  /**
   * Resolves an admin-managed redirect (or a slug-history entry) for a path
   * that would otherwise 404. Returns null when nothing matches — the caller
   * then falls through to notFound().
   */
  resolveRedirect: (fromPath: string) =>
    apiFetch<ResolvedRedirect | null>('/seo/redirect', {
      params: { from: fromPath },
      next: { revalidate: 3600, tags: ['seo-redirects'] },
    }),

  /** Admin-authored FAQs attached to a category, brand or other entity. */
  getFaqs: (entityType: string, entityId: string) =>
    apiFetch<SeoFaq[]>(`/seo/faqs/${entityType}/${entityId}`, {
      next: { revalidate: 300, tags: ['seo-faqs', `seo-faqs:${entityType}:${entityId}`] },
    }),
};
