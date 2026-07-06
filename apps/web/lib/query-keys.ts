export const queryKeys = {
  homepage: ['homepage'] as const,
  products: (filters?: Record<string, unknown>) => ['products', filters] as const,
  product: (slug: string) => ['product', slug] as const,
  categories: ['categories'] as const,
  category: (slug: string, filters?: Record<string, unknown>) =>
    ['category', slug, filters] as const,
  brands: ['brands'] as const,
  collection: (slug: string, filters?: Record<string, unknown>) =>
    ['collection', slug, filters] as const,
  search: (q: string) => ['search', q] as const,
  cart: ['cart'] as const,
  orders: ['orders'] as const,
  order: (id: string) => ['order', id] as const,
  profile: ['profile'] as const,
  addresses: ['addresses'] as const,
  wishlist: ['wishlist'] as const,
  blogs: ['blogs'] as const,
  blog: (slug: string) => ['blog', slug] as const,
  faqs: ['faqs'] as const,
  cmsPage: (slug: string) => ['cms-page', slug] as const,
  me: ['me'] as const,
};
