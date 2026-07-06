import type {
  ProductListItem,
  ProductDetail,
  Cart,
  OrderSummary,
  AuthTokens,
  AuthUser,
  Address,
  ApiResponse,
  ProductFilter,
  AddToCartInput,
  CreateOrderInput,
  CheckoutValidateInput,
  RegisterInput,
  LoginInput,
} from '@repo/types';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productCount?: number;
}

export interface CategoryDetail extends Category {
  subcategories: Array<{
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
  }>;
  products: ProductListItem[];
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  products?: ProductListItem[];
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  publishedAt: string | null;
}

export interface BlogDetail extends BlogPost {
  content: string;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  category: string | null;
}

export interface Banner {
  id: string;
  title: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
}

export interface HomepageData {
  banners: Banner[];
  featuredProducts: ProductListItem[];
  categories: Category[];
  collections: Collection[];
}

export interface CmsPage {
  title: string;
  slug: string;
  content: string;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface OrderItem {
  id: string;
  productName: string;
  variantSku: string;
  variantAttributes: Record<string, string>;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
  imageUrl?: string | null;
}

export interface OrderDetail extends OrderSummary {
  items: OrderItem[];
  shippingAddress: Address;
  billingAddress: Address;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  taxAmount: string;
  updatedAt: string;
}

export interface WishlistItem {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  price: string;
  imageUrl: string | null;
  variantAttributes: Record<string, string>;
  inStock: boolean;
}

export interface UserProfile extends AuthUser {
  phone: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface CheckoutValidation {
  valid: boolean;
  cart: Cart;
  shippingAmount: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  couponApplied: boolean;
  couponCode: string | null;
}

export interface SearchResult {
  products: ProductListItem[];
  categories: Category[];
  brands: Brand[];
  query: string;
}

export type {
  ProductListItem,
  ProductDetail,
  Cart,
  OrderSummary,
  AuthTokens,
  AuthUser,
  Address,
  ApiResponse,
  ProductFilter,
  AddToCartInput,
  CreateOrderInput,
  CheckoutValidateInput,
  RegisterInput,
  LoginInput,
};
