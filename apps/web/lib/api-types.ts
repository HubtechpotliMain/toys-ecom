import type { CustomerShipment, CustomerTracking } from '@repo/types';
import type {
  SearchView,
  CardView,
  ProductDetail,
  StorefrontPdpResponse,
  ProductReviewItem,
  Cart,
  CartItem,
  CartTotals,
  SavedCartItem,
  WishlistItem,
  CompareItem,
  OrderSummary,
  AuthTokens,
  AuthUser,
  Address,
  ApiResponse,
  ProductFilter,
  AddToCartInput,
  CreateOrderInput,
  CheckoutValidateInput,
  PaymentSessionResponse,
  PaymentVerifyResponse,
  PincodeLookup,
  CheckoutValidation,
  RegisterInput,
  LoginInput,
  AccountDashboard,
  CustomerPreferences,
  ReturnSummary,
  ReturnDetail,
  ReturnEligibility,
  CreateReturnInput,
  RefundSummary,
  LoyaltyBalance,
  LoyaltyTransaction,
} from '@repo/types';

export type {
  AccountDashboard,
  CustomerPreferences,
  ReturnSummary,
  ReturnDetail,
  ReturnEligibility,
  CreateReturnInput,
  RefundSummary,
  LoyaltyBalance,
  LoyaltyTransaction,
};

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productCount?: number;
  isFeatured?: boolean;
  updatedAt?: string | null;
}

export interface Subcategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl: string | null;
}

export interface CategoryDetail extends Category {
  metaTitle?: string | null;
  metaDescription?: string | null;
  exploreCanonicalPath?: string | null;
  subcategories: Subcategory[];
  products: SearchView[];
  meta?: { page: number; limit: number; total: number };
}

export interface CategoryNode extends Category {
  subcategories: Subcategory[];
}

export interface HeaderCategoryNavigationPayload {
  enabled: boolean;
  categories: CategoryNode[];
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  updatedAt?: string | null;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  updatedAt?: string | null;
  /** `manual` | `rule_based` | `campaign` | `trending` | … — see collections.collection_type. */
  collectionType?: string | null;
  /** Automatic-membership rules; see catalog.service.resolveRuleBasedProducts. */
  rules?: Record<string, unknown> | null;
  products?: SearchView[];
  /** How `products` was resolved: curated membership, automatic rules, or neither. */
  resolvedBy?: 'manual' | 'rules' | 'empty';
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

export interface PolicySummary {
  id: string;
  type: string;
  title: string;
  slug: string;
  version: number;
  effectiveAt: string | null;
  updatedAt: string;
}

export interface PolicyDetail extends PolicySummary {
  content: string;
  isActive: boolean;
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

export interface HeroSection {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  ctaText: string | null;
  ctaLink: string | null;
}

export interface FeaturedReview {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  createdAt: string;
  authorName: string | null;
  productName: string;
  productSlug: string;
}

export interface HomepageData {
  banners: Banner[];
  hero: HeroSection[];
  sections: Array<{ id: string; type: string; title: string | null; config: string }>;
  categories: Category[];
  brands: Brand[];
  collections: Collection[];
  featuredProducts: CardView[];
  bestSellers: CardView[];
  newArrivals: CardView[];
  trendingProducts: CardView[];
  featuredReviews: FeaturedReview[];
  announcements: import('@repo/types').AnnouncementItem[];
  shopByCategory: ShopByCategoryPayload | null;
  trustedBrands: import('@repo/types').TrustedBrandsPayload | null;
  chooseYourAdventure: import('@repo/types').AdventureSectionPayload | null;
}

export interface HomepageCategoryItem {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  /** Stored renditions of `image`, when the API found them. */
  imageVariants?: import('@repo/types').ImageVariantMap;
  productCount: number;
  sortOrder: number;
}

export interface ShopByCategoryPayload {
  enabled: boolean;
  heading: string;
  subtitle: string;
  maxCategories: number;
  desktopColumns: number;
  tabletColumns: number;
  mobileColumns: number;
  padding: string;
  background: string;
  categories: HomepageCategoryItem[];
}

export interface CmsPage {
  id?: string;
  title: string;
  slug: string;
  content: string;
  blocks?: Array<{
    id: string;
    componentKey: string;
    props: Record<string, unknown>;
    sortOrder: number;
  }>;
  pageType?: string;
  status?: string;
  locale?: string;
  metaTitle: string | null;
  metaDescription: string | null;
  isPublished?: boolean;
  publishedAt?: string | null;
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
  /** Null if the product has since been deleted — the order item snapshot
   * (productName/variantSku above) always survives that, the link doesn't. */
  productSlug?: string | null;
}

export interface OrderDetail extends OrderSummary {
  items: OrderItem[];
  shippingAddress: Address;
  billingAddress: Address;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  /** COD handling fee charged on this order ("0.00" for prepaid). */
  codFee?: string;
  taxAmount: string;
  updatedAt: string;
  statusHistory?: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    notes: string | null;
    createdAt: string;
  }>;
  /** Legacy fields always; the unified fields (statusLabel, events…) while manual shipping is on. */
  shipment?: ({
    awbCode: string | null;
    courierName: string | null;
    trackingUrl: string | null;
    estimatedDelivery: string | null;
    status: string | null;
  } & Partial<Omit<CustomerShipment, 'awbCode' | 'courierName' | 'trackingUrl' | 'estimatedDelivery' | 'status'>>) | null;
  /** Present while manual shipping is on: the five-step tracker and any action needed. */
  tracking?: CustomerTracking;
  paymentMethod?: string | null;
  canCancel?: boolean;
  canReturn?: boolean;
  invoiceUrl?: string | null;
}

/** Response shape for the public /orders/track lookup — deliberately a
 * narrower subset of OrderDetail (no addresses, no payment method). */
export interface GuestOrderTracking {
  orderNumber: string;
  status: string;
  createdAt: string;
  items: Array<{ productName: string; imageUrl: string | null; productSlug: string | null; quantity: number }>;
  shipment: ({
    awbCode: string | null;
    courierName: string | null;
    status: string | null;
    trackingUrl: string | null;
  } & Partial<Omit<CustomerShipment, 'awbCode' | 'courierName' | 'trackingUrl' | 'status'>>) | null;
  tracking?: CustomerTracking;
}

export interface PaginatedOrders {
  data: OrderSummary[];
  meta: { page: number; limit: number; total: number };
}

export interface UserProfile extends AuthUser {
  phone: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export type { CheckoutValidation } from '@repo/types';

export interface SearchResult {
  products: SearchView[];
  categories: Category[];
  brands: Brand[];
  collections?: Array<{ id: string; name: string; slug: string; description: string | null }>;
  blogs?: Array<{ id: string; title: string; slug: string; excerpt: string | null; coverImageUrl?: string | null }>;
  suggestions: string[];
  trending: string[];
  query: string;
  total: number;
  latencyMs?: number;
  processingTimeMs?: number;
  /** What the engine actually matched (intent phrases and filler words removed). */
  effectiveQuery?: string;
  page?: number;
  pageSize?: number;
  totalPages?: number;
  /** auto = results are for `corrected`; suggest = offered, results are for the original. */
  correction?: { mode: 'auto' | 'suggest'; original: string; corrected: string; resultCount?: number } | null;
  /** Id of this search in our own logs (first page only); lets later events refer to it without its words. */
  searchId?: string;
  /** A Hindi-script query and the catalogue words it was read as ("गाड़ी" as "car"). */
  understood?: { from: string; as: string } | null;
  /** No exact match; these results match some of the words. */
  relaxed?: boolean;
  /** What a partial answer is partial on: some of the words, or only the age / budget understood. */
  relaxedBy?: 'words' | 'filters' | null;
  /** The store does not carry what was searched for; closest things it does carry. */
  related?: string[];
  browseCategories?: Array<{ slug: string; name: string; href: string; count: number }>; // zero results only: biggest categories, real counts
  /** Price / age read out of the query ("under 500", "for 5 year old"). */
  intent?: { labels: string[]; minPrice?: number; maxPrice?: number } | null;
  engine?: 'meilisearch' | 'database';
  /** The search engine was unavailable and a simpler fallback answered. */
  degraded?: boolean;
  facets?: { categories: SearchCategoryFacet[] };
}

export interface SearchCategoryFacet {
  slug: string;
  name: string;
  href: string;
  count: number;
  kind: 'category' | 'subcategory';
}

/** GET /search/autocomplete — the header dropdown. */
export interface AutocompleteResult {
  query: string;
  correctedQuery: string | null;
  didYouMean: string | null;
  queries: string[];
  categories: Array<{ name: string; href: string; count: number; kind: 'category' | 'subcategory' }>;
  brands: Array<{ name: string; slug: string; href: string }>;
  products: SearchView[];
  total: number;
  engine: 'meilisearch' | 'database';
  degraded: boolean;
}

export type SearchEventType = 'click' | 'suggestion_selected' | 'correction_accepted' | 'add_to_cart' | 'purchase';

export interface SearchEventPayload {
  type: SearchEventType;
  query: string;
  productId?: string;
  position?: number;
  surface?: 'autocomplete' | 'results';
  suggestionType?: 'product' | 'query' | 'category' | 'brand' | 'recent' | 'trending' | 'correction';
}

export interface SearchSuggestion {
  type: 'product' | 'category' | 'brand';
  id: string;
  label: string;
  slug?: string;
}

export interface SearchFilters {
  categoryId?: string;
  brandId?: string;
  /** Slug form — same `?brand=<slug>` the storefront's shared FilterSidebar
   *  writes for category/products. Resolved server-side against Meilisearch's
   *  indexed `brandSlug` filterable attribute. */
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  ageMin?: number;
  ageMax?: number;
  minRating?: number;
  inStock?: boolean;
  sort?: 'relevance' | 'popularity' | 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'trending' | 'discount';
  limit?: number;
  offset?: number;
  /** Category or subcategory slug (the results page's category facet). */
  category?: string;
  /** Age band slug (`3-5-years`), resolved server-side from the age dimension. */
  age?: string;
  /** 1-based page number. */
  page?: number;
  /** "Search instead for …": never auto-correct. */
  exact?: boolean;
}

export interface DiscoveryDimensionNavItem {
  id: string;
  type: string;
  slug: string;
  name: string;
  icon: string | null;
  imageUrl: string | null;
  emoji?: string;
}

export interface DiscoveryNavTree {
  age: DiscoveryDimensionNavItem[];
  interest: DiscoveryDimensionNavItem[];
  occasion: DiscoveryDimensionNavItem[];
  budget: DiscoveryDimensionNavItem[];
  trending: DiscoveryDimensionNavItem[];
}

export interface DiscoveryFaqItem {
  question: string;
  answer: string;
}

export interface DiscoveryDimensionDetail {
  id: string;
  type: string;
  slug: string;
  name: string;
  description: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  buyingGuide: string | null;
  faq: DiscoveryFaqItem[];
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalPath: string | null;
  metadata: Record<string, unknown> | null;
}

export interface DiscoveryLandingPayload {
  dimension: DiscoveryDimensionDetail;
  products: SearchView[];
  meta: { page: number; limit: number; total: number };
  relatedDimensions?: DiscoveryDimensionNavItem[];
  trendingProducts?: CardView[];
}

export interface BrandDetail extends Brand {
  products: SearchView[];
  productCount?: number; // all of the brand's products, not just the first page; absent on an older API
}

export type {
  SearchView,
  CardView,
  ProductDetail,
  StorefrontPdpResponse,
  ProductReviewItem,
  Cart,
  CartItem,
  CartTotals,
  SavedCartItem,
  WishlistItem,
  CompareItem,
  OrderSummary,
  AuthTokens,
  AuthUser,
  Address,
  ApiResponse,
  ProductFilter,
  AddToCartInput,
  CreateOrderInput,
  CheckoutValidateInput,
  PaymentSessionResponse,
  PaymentVerifyResponse,
  PincodeLookup,
  RegisterInput,
  LoginInput,
};
