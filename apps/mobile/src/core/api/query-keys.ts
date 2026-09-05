/**
 * Every query key in one place so invalidation is grep-able. Roots listed in
 * query-client.ts PERSISTED_ROOTS survive app restarts.
 */
export const qk = {
  home: {
    all: ['home'] as const,
    data: ['home', 'data'] as const,
    banners: ['home', 'banners'] as const,
    cms: ['home', 'cms'] as const,
    sections: ['home', 'sections'] as const,
    ageGroups: ['home', 'age-groups'] as const,
    recommendations: (block: string) => ['home', 'recommendations', block] as const,
  },
  categories: {
    all: ['categories'] as const,
    tree: ['categories', 'tree'] as const,
    detail: (slug: string, filters: object) => ['categories', 'detail', slug, filters] as const,
  },
  brands: {
    all: ['brands'] as const,
    list: ['brands', 'list'] as const,
    detail: (slug: string, filters: object) => ['brands', 'detail', slug, filters] as const,
  },
  collections: {
    all: ['collections'] as const,
    list: ['collections', 'list'] as const,
    detail: (slug: string, filters: object) => ['collections', 'detail', slug, filters] as const,
  },
  discovery: {
    nav: ['discovery', 'nav'] as const,
    landing: (type: string, slug: string) => ['discovery', type, slug] as const,
    products: (type: string, slug: string, filters: object) => ['discovery', type, slug, 'products', filters] as const,
  },
  products: {
    list: (filters: object) => ['products', 'list', filters] as const,
  },
  product: {
    detail: (slug: string) => ['product', slug] as const,
    reviews: (productId: string) => ['product', productId, 'reviews'] as const,
  },
  search: {
    results: (q: string, filters: object) => ['search', q, filters] as const,
    suggestions: (q: string) => ['search', 'suggestions', q] as const,
    trending: ['search', 'trending'] as const,
  },
  cart: {
    all: ['cart'] as const,
    current: ['cart', 'current'] as const,
    preview: (params: object) => ['cart', 'preview', params] as const,
  },
  wishlist: {
    all: ['wishlist'] as const,
  },
  account: {
    me: ['account', 'me'] as const,
    preferences: ['account', 'preferences'] as const,
    addresses: ['account', 'addresses'] as const,
    sessions: ['account', 'sessions'] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (filters: object) => ['orders', 'list', filters] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
    status: (id: string) => ['orders', 'status', id] as const,
  },
  checkout: {
    validate: (params: object) => ['checkout', 'validate', params] as const,
    pincode: (pin: string) => ['checkout', 'pincode', pin] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: ['notifications', 'list'] as const,
    unread: ['notifications', 'unread'] as const,
  },
  settings: {
    public: ['settings', 'public'] as const,
    flags: ['settings', 'flags'] as const,
  },
  content: {
    page: (slug: string) => ['content', 'page', slug] as const,
    policy: (slug: string) => ['content', 'policy', slug] as const,
    faqs: ['content', 'faqs'] as const,
    promotions: ['content', 'promotions'] as const,
  },
};
