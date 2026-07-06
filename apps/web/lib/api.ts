import { apiFetch } from './api-client';
import type {
  ProductListItem,
  ProductDetail,
  ProductFilter,
  Cart,
  AddToCartInput,
  OrderSummary,
  OrderDetail,
  CreateOrderInput,
  CheckoutValidateInput,
  CheckoutValidation,
  RegisterInput,
  LoginInput,
  AuthTokens,
  AuthUser,
  Address,
  Category,
  CategoryDetail,
  Brand,
  Collection,
  HomepageData,
  BlogPost,
  BlogDetail,
  Faq,
  CmsPage,
  WishlistItem,
  UserProfile,
  SearchResult,
} from './api-types';

async function withAuth<T>(
  fn: (token: string | null, guestId: string | null) => Promise<T>,
  token?: string | null,
  guestId?: string | null,
): Promise<T> {
  return fn(token ?? null, guestId ?? null);
}

export const catalogApi = {
  getHomepage: () => apiFetch<HomepageData>('/cms/homepage'),

  getProducts: (filters?: ProductFilter, token?: string | null) =>
    apiFetch<ProductListItem[]>('/products', { params: filters as Record<string, string | number | undefined>, token }),

  getProduct: (slug: string) => apiFetch<ProductDetail>(`/products/${slug}`),

  getCategories: () => apiFetch<Category[]>('/categories'),

  getCategory: (slug: string, filters?: ProductFilter) =>
    apiFetch<CategoryDetail>(`/categories/${slug}`, {
      params: filters as Record<string, string | number | undefined>,
    }),

  getBrands: () => apiFetch<Brand[]>('/brands'),

  getCollection: (slug: string, filters?: ProductFilter) =>
    apiFetch<Collection>(`/collections/${slug}`, {
      params: filters as Record<string, string | number | undefined>,
    }),

  search: (q: string, limit = 20) =>
    apiFetch<SearchResult>('/search', { params: { q, limit } }),
};

export const cartApi = {
  getCart: (token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<Cart>('/cart', { token: t, guestId: g }),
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

  forgotPassword: (email: string) =>
    apiFetch<null>('/auth/forgot-password', { method: 'POST', body: { email } }),

  me: (token: string) => apiFetch<AuthUser>('/auth/me', { token }),

  refresh: (refreshToken: string) =>
    apiFetch<AuthTokens>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    }),
};

export const orderApi = {
  getOrders: (token: string) => apiFetch<OrderSummary[]>('/orders', { token }),

  getOrder: (id: string, token: string) => apiFetch<OrderDetail>(`/orders/${id}`, { token }),

  createOrder: (input: CreateOrderInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) => apiFetch<OrderDetail>('/orders', { method: 'POST', body: input, token: t, guestId: g }),
      token,
      guestId,
    ),

  validateCheckout: (input: CheckoutValidateInput, token?: string | null, guestId?: string | null) =>
    withAuth(
      (t, g) =>
        apiFetch<CheckoutValidation>('/checkout/validate', {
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
  getProfile: (token: string) => apiFetch<UserProfile>('/account/profile', { token }),

  updateProfile: (data: Partial<Pick<UserProfile, 'firstName' | 'lastName' | 'phone'>>, token: string) =>
    apiFetch<UserProfile>('/account/profile', { method: 'PATCH', body: data, token }),

  getAddresses: (token: string) => apiFetch<Address[]>('/account/addresses', { token }),

  createAddress: (address: Address, token: string) =>
    apiFetch<Address>('/account/addresses', { method: 'POST', body: address, token }),

  updateAddress: (id: string, address: Partial<Address>, token: string) =>
    apiFetch<Address>(`/account/addresses/${id}`, { method: 'PATCH', body: address, token }),

  deleteAddress: (id: string, token: string) =>
    apiFetch<null>(`/account/addresses/${id}`, { method: 'DELETE', token }),
};

export const wishlistApi = {
  getWishlist: (token: string) => apiFetch<WishlistItem[]>('/wishlist', { token }),

  addItem: (variantId: string, token: string) =>
    apiFetch<WishlistItem[]>('/wishlist/items', { method: 'POST', body: { variantId }, token }),

  removeItem: (itemId: string, token: string) =>
    apiFetch<WishlistItem[]>(`/wishlist/items/${itemId}`, { method: 'DELETE', token }),
};

export const cmsApi = {
  getBlogs: () => apiFetch<BlogPost[]>('/blogs'),

  getBlog: (slug: string) => apiFetch<BlogDetail>(`/blogs/${slug}`),

  getFaqs: () => apiFetch<Faq[]>('/cms/faqs'),

  getPage: (slug: string) => apiFetch<CmsPage>(`/cms/pages/${slug}`),

  submitContact: (data: { name: string; email: string; subject: string; message: string }) =>
    apiFetch<null>('/cms/contact', { method: 'POST', body: data }),

  subscribeNewsletter: (email: string) =>
    apiFetch<null>('/cms/newsletter', { method: 'POST', body: { email } }),
};
