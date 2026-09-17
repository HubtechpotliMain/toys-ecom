/**
 * App-side view of API payloads that are not exported from @repo/types.
 * Shapes mirror the API's controllers/services (verified in Phase 1/2).
 */
import type {
  AdventureSectionPayload,
  AgeGroupDto,
  AnnouncementItem,
  BannerItemDto,
  BannerSlotDto,
  CardView,
  ContentSectionDto,
  FeaturedReview,
  HeroSection,
  HomepageBannersPayload,
  PaginationMeta,
  SearchView,
  ShopByCategoryPayload,
  TrustedBrandsPayload,
} from '@repo/types';

export type { BannerItemDto, BannerSlotDto, HomepageBannersPayload, ContentSectionDto, AgeGroupDto, SearchView, CardView, PaginationMeta };

export interface CategoryEntity {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isFeatured: boolean;
  sortOrder: number;
  parentId?: string | null;
}

export interface SubcategoryEntity {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
}

export interface CategoryTreeNode extends CategoryEntity {
  subcategories: SubcategoryEntity[];
}

export interface BrandEntity {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
}

export interface CollectionEntity {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl?: string | null;
}

export interface HomepageData {
  banners: unknown[];
  hero: HeroSection[];
  sections: { id: string; type: string; title: string | null; config: string }[];
  categories: CategoryEntity[];
  brands: BrandEntity[];
  collections: CollectionEntity[];
  featuredProducts: CardView[];
  bestSellers: CardView[];
  newArrivals: CardView[];
  trendingProducts: CardView[];
  featuredReviews: FeaturedReview[];
  announcements: AnnouncementItem[];
  shopByCategory: ShopByCategoryPayload | null;
  trustedBrands: TrustedBrandsPayload | null;
  chooseYourAdventure: AdventureSectionPayload | null;
}

export type ProductSort = 'newest' | 'popular' | 'price_asc' | 'price_desc';

export interface ProductListFilters {
  category?: string;
  subcategory?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  age?: string;
  discount?: '10' | '20' | '30' | '40' | '40plus';
  inStock?: boolean;
  sort?: ProductSort;
  featured?: string;
  dimension?: string;
  q?: string;
}

export interface Paged<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface CategoryPage extends CategoryEntity {
  exploreCanonicalPath: string | null;
  subcategories: SubcategoryEntity[];
  products: SearchView[];
  meta: PaginationMeta;
}

export interface BrandPage extends BrandEntity {
  products: SearchView[];
}

export interface CollectionPage extends CollectionEntity {
  products: SearchView[];
}

export interface SearchEntityHit {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  logoUrl?: string | null;
}

export interface SearchResponse {
  products: SearchView[];
  total: number;
  query: string;
  categories: SearchEntityHit[];
  brands: SearchEntityHit[];
  collections: SearchEntityHit[];
  blogs: { id: string; title?: string; slug?: string }[];
  trending: { query: string; count?: number }[];
  facets?: Record<string, Record<string, number>>;
  suggestions?: string[];
  meta?: { limit: number; offset: number; total: number };
}

export interface SearchSuggestion {
  type: 'product' | 'category' | 'brand' | string;
  id: string;
  label: string;
  slug?: string;
}

export interface SuggestionsResponse {
  suggestions: SearchSuggestion[];
  trending: string[];
}

export interface DiscoveryLanding {
  dimension: {
    id: string;
    type: string;
    slug: string;
    name: string;
    description: string | null;
    imageUrl?: string | null;
    heroImageUrl?: string | null;
    metadata?: Record<string, unknown>;
  };
  products: SearchView[];
  meta: PaginationMeta;
  related?: { id: string; type: string; slug: string; name: string; imageUrl?: string | null }[];
}

export interface AddressEntity {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  type?: string | null;
  isDefault: boolean;
}

export interface AddressInput {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  isDefault?: boolean;
}

export interface OrderItemEntity {
  id: string;
  variantId: string | null;
  productName: string;
  productSlug: string | null;
  imageUrl: string | null;
  variantSku: string | null;
  variantAttributes: Record<string, string> | null;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
}

export interface OrderStatusEvent {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  paymentStatusFrom: string | null;
  paymentStatusTo: string | null;
  actorType: string;
  notes: string | null;
  createdAt: string;
}

export interface OrderShipment {
  id: string;
  awbCode: string | null;
  courierName: string | null;
  status: string | null;
  trackingUrl: string | null;
  estimatedDelivery: string | null;
}

export interface OrderDetailEntity {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  paymentMethod: string | null;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  taxAmount: string;
  totalAmount: string;
  currency: string;
  shippingAddress: AddressInput & { email?: string };
  billingAddress: AddressInput;
  guestPhone: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemEntity[];
  statusHistory: OrderStatusEvent[];
  shipment: OrderShipment | null;
  canCancel: boolean;
  canReturn: boolean;
  customerName?: string;
}

export interface CheckoutOrderStatus {
  status: string;
  paymentStatus: string;
  orderId: string;
  orderNumber: string;
}

export interface PublicSettings {
  [key: string]: unknown;
  mobile?: {
    minSupportedBuild: number;
    latestBuild: number;
    androidStoreUrl: string | null;
    iosStoreUrl: string | null;
  };
}

export interface FeatureFlag {
  key: string;
  isEnabled: boolean;
}

export interface CmsPolicy {
  id: string;
  slug: string;
  title: string;
  content: string;
  updatedAt?: string;
}

export interface CmsPageDto {
  id: string;
  slug: string;
  title: string;
  blocks?: { id: string; componentKey: string; props?: Record<string, unknown> }[];
  content?: string | null;
  seo?: { title?: string; description?: string } | null;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category?: string | null;
}

export interface PromotionEntity {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  bannerUrl?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  couponCode?: string | null;
}

export interface LoyaltyBalance {
  points: number;
  tier?: string | null;
  pendingPoints?: number;
}

export interface DeviceRegistration {
  expoPushToken: string;
  platform: 'ios' | 'android';
  deviceId?: string;
  appVersion?: string;
  locale?: string;
}
