export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  dashboard: {
    stats: ['dashboard', 'stats'] as const,
  },
  plm: {
    dashboard: ['plm', 'dashboard'] as const,
    search: (params?: Record<string, unknown>) => ['plm', 'search', params] as const,
    draft: (id: string, step: string) => ['plm', 'draft', id, step] as const,
    analytics: (params?: Record<string, unknown>) => ['plm', 'analytics', params] as const,
    leaderboard: (type: string, params?: Record<string, unknown>) => ['plm', 'leaderboard', type, params] as const,
    relationships: (id: string) => ['plm', 'relationships', id] as const,
    relationshipRules: ['plm', 'relationship-rules'] as const,
    importExportJobs: ['plm', 'import-export'] as const,
    validation: (id?: string) => ['plm', 'validation', id] as const,
  },
  ai: {
    pending: (params?: Record<string, unknown>) => ['ai', 'pending', params] as const,
    health: ['ai', 'health'] as const,
    providers: ['ai', 'providers'] as const,
    prompts: (module?: string) => ['ai', 'prompts', module] as const,
    promptDetail: (slug: string) => ['ai', 'prompt', slug] as const,
    logs: (params?: Record<string, unknown>) => ['ai', 'logs', params] as const,
    usage: (days?: number) => ['ai', 'usage', days] as const,
    analytics: (days?: number) => ['ai', 'analytics', 'dashboard', days] as const,
    analyticsPrompts: (days?: number) => ['ai', 'analytics', 'prompts', days] as const,
    analyticsProviders: (days?: number) => ['ai', 'analytics', 'providers', days] as const,
    analyticsCost: (days?: number) => ['ai', 'analytics', 'cost', days] as const,
    cost: (days?: number) => ['ai', 'cost', days] as const,
    cache: ['ai', 'cache'] as const,
    jobs: (params?: Record<string, unknown>) => ['ai', 'jobs', params] as const,
    job: (id: string) => ['ai', 'job', id] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (params?: Record<string, unknown>) => ['orders', 'list', params] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
    summary: ['orders', 'summary'] as const,
    kpis: (range?: string) => ['orders', 'kpis', range] as const,
    sla: ['orders', 'sla'] as const,
    reports: (range?: string) => ['orders', 'reports', range] as const,
  },
  fulfillment: {
    packingQueue: (params?: Record<string, unknown>) => ['fulfillment', 'packing-queue', params] as const,
  },
  shipping: {
    shipment: (orderId: string) => ['shipping', 'shipment', orderId] as const,
  },
  returns: {
    all: ['returns'] as const,
    list: (params?: Record<string, unknown>) => ['returns', 'list', params] as const,
    detail: (id: string) => ['returns', 'detail', id] as const,
    summary: ['returns', 'summary'] as const,
  },
  refunds: {
    all: ['refunds'] as const,
    list: (params?: Record<string, unknown>) => ['refunds', 'list', params] as const,
  },
  products: {
    all: ['products'] as const,
    list: (params?: Record<string, unknown>) => ['products', 'list', params] as const,
    detail: (id: string) => ['products', 'detail', id] as const,
  },
  categories: {
    all: ['categories'] as const,
    list: (params?: Record<string, unknown>) => ['categories', 'list', params] as const,
    detail: (id: string) => ['categories', 'detail', id] as const,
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
    summary: ['inventory', 'summary'] as const,
  },
  warehouses: {
    all: ['warehouses'] as const,
    list: (params?: Record<string, unknown>) => ['warehouses', 'list', params] as const,
    detail: (id: string) => ['warehouses', 'detail', id] as const,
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
  discovery: {
    all: ['discovery'] as const,
    list: (params?: Record<string, unknown>) => ['discovery', 'list', params] as const,
  },
  homepage: {
    config: ['homepage', 'config'] as const,
    shopByCategory: ['homepage', 'shop-by-category'] as const,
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
    all: ['media'] as const,
    list: (params?: Record<string, unknown>) => ['media', 'list', params] as const,
    detail: (id: string) => ['media', 'detail', id] as const,
    folders: (parentId?: string) => ['media', 'folders', parentId] as const,
    collections: (q?: string) => ['media', 'collections', q] as const,
    analytics: () => ['media', 'analytics'] as const,
    duplicates: () => ['media', 'duplicates'] as const,
    versions: (id: string) => ['media', 'versions', id] as const,
    usages: (id: string) => ['media', 'usages', id] as const,
  },
} as const;
