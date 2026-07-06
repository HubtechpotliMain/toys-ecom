export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  dashboard: {
    stats: ['dashboard', 'stats'] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (params?: Record<string, unknown>) => ['orders', 'list', params] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
  },
  products: {
    all: ['products'] as const,
    list: (params?: Record<string, unknown>) => ['products', 'list', params] as const,
    detail: (id: string) => ['products', 'detail', id] as const,
  },
  categories: {
    all: ['categories'] as const,
    list: (params?: Record<string, unknown>) => ['categories', 'list', params] as const,
  },
  brands: {
    all: ['brands'] as const,
    list: (params?: Record<string, unknown>) => ['brands', 'list', params] as const,
  },
  coupons: {
    all: ['coupons'] as const,
    list: (params?: Record<string, unknown>) => ['coupons', 'list', params] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (params?: Record<string, unknown>) => ['customers', 'list', params] as const,
  },
  inventory: {
    all: ['inventory'] as const,
    list: (params?: Record<string, unknown>) => ['inventory', 'list', params] as const,
  },
  reviews: {
    all: ['reviews'] as const,
    list: (params?: Record<string, unknown>) => ['reviews', 'list', params] as const,
  },
  banners: {
    all: ['banners'] as const,
    list: (params?: Record<string, unknown>) => ['banners', 'list', params] as const,
  },
  collections: {
    all: ['collections'] as const,
    list: (params?: Record<string, unknown>) => ['collections', 'list', params] as const,
  },
  homepage: {
    config: ['homepage', 'config'] as const,
  },
  blogs: {
    all: ['blogs'] as const,
    list: (params?: Record<string, unknown>) => ['blogs', 'list', params] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: (params?: Record<string, unknown>) => ['notifications', 'list', params] as const,
  },
  support: {
    all: ['support'] as const,
    list: (params?: Record<string, unknown>) => ['support', 'list', params] as const,
  },
  seo: {
    config: ['seo', 'config'] as const,
  },
  reports: {
    summary: (range?: string) => ['reports', 'summary', range] as const,
  },
  settings: {
    all: ['settings'] as const,
  },
  roles: {
    all: ['roles'] as const,
    list: (params?: Record<string, unknown>) => ['roles', 'list', params] as const,
  },
  admins: {
    all: ['admins'] as const,
    list: (params?: Record<string, unknown>) => ['admins', 'list', params] as const,
  },
  auditLogs: {
    list: (params?: Record<string, unknown>) => ['audit-logs', 'list', params] as const,
  },
  media: {
    list: (params?: Record<string, unknown>) => ['media', 'list', params] as const,
  },
} as const;
