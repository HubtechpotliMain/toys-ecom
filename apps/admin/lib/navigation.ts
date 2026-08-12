import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle,
  FileUp,
  FileDown,
  GitBranch,
  FileText,
  Flag,
  FolderTree,
  Gift,
  HelpCircle,
  Home,
  Image,
  Key,
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  Lock,
  MessageSquare,
  Package,
  Palette,
  Search,
  ScanSearch,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  Ticket,
  TrendingUp,
  Truck,
  User,
  Users,
  Warehouse,
  Webhook,
  Megaphone,
  Percent,
  Puzzle,
  Layers,
  ScanBarcode,
  ClipboardList,
  ArrowLeftRight,
  Building2,
  Mail,
  Share2,
  CircleDollarSign,
  Receipt,
  Wand2,
} from 'lucide-react';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Permission required (super_admin bypasses) */
  permission?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * Enterprise admin module registry → sidebar.
 * Do not remove modules; re-home under the correct group instead.
 */
export const navigation: NavGroup[] = [
  {
    label: 'Dashboard',
    items: [
      { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { title: 'Analytics Hub', href: '/analytics', icon: Activity, permission: 'analytics:read' },
      { title: 'Executive', href: '/analytics/executive', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Reports', href: '/analytics/reports', icon: FileText, permission: 'analytics:read' },
      { title: 'Forecasts', href: '/analytics/forecasts', icon: TrendingUp, permission: 'analytics:read' },
      { title: 'AI Insights', href: '/analytics/insights', icon: Sparkles, permission: 'analytics:read' },
      { title: 'Alerts', href: '/analytics/alerts', icon: Bell, permission: 'analytics:read' },
      { title: 'Classic Reports', href: '/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Catalog Management',
    items: [
      { title: 'Catalog Hub', href: '/catalog', icon: Layers, permission: 'plm:read' },
      { title: 'Product Types', href: '/catalog/product-types', icon: Puzzle, permission: 'plm:read' },
      { title: 'Attribute Groups', href: '/catalog/attribute-groups', icon: FolderTree, permission: 'plm:read' },
      { title: 'Attributes', href: '/catalog/attributes', icon: Palette, permission: 'plm:read' },
      { title: 'Attribute Sets', href: '/catalog/attribute-sets', icon: Boxes, permission: 'plm:read' },
      { title: 'Templates', href: '/catalog/templates', icon: LayoutTemplate, permission: 'plm:read' },
      { title: 'Catalog Rules', href: '/catalog/rules', icon: ClipboardList, permission: 'plm:read' },
      { title: 'Brands', href: '/brands', icon: Store },
      { title: 'Categories', href: '/categories', icon: FolderTree },
    ],
  },
  {
    label: 'Product Management',
    items: [
      { title: 'Product Dashboard', href: '/product-dashboard', icon: LayoutDashboard },
      { title: 'Products', href: '/products', icon: Package },
      { title: 'Collections', href: '/collections', icon: Boxes },
      { title: 'Variants', href: '/variants', icon: Layers, permission: 'variants:read' },
      { title: 'Reviews', href: '/reviews', icon: Star },
      { title: 'Product Approval', href: '/approval-queue', icon: Shield, permission: 'plm:approve' },
      { title: 'Product Validation', href: '/validation-dashboard', icon: CheckCircle, permission: 'plm:read' },
      { title: 'Media Library', href: '/media', icon: Image },
      { title: 'Product Analytics', href: '/product-analytics', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Relationships', href: '/product-relationships', icon: GitBranch, permission: 'plm:write' },
      { title: 'Publishing', href: '/publishing', icon: Package, permission: 'plm:publish' },
      { title: 'Import', href: '/import-products', icon: FileUp, permission: 'plm:bulk' },
      { title: 'Export', href: '/export-products', icon: FileDown, permission: 'plm:bulk' },
      { title: 'Bulk Operations', href: '/bulk-operations', icon: Boxes, permission: 'plm:bulk' },
      { title: 'Bulk AI SEO', href: '/bulk-ai-seo', icon: Wand2, permission: 'ai:seo:write' },
      { title: 'Discovery', href: '/discovery', icon: Gift },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { title: 'Warehouses', href: '/warehouses', icon: Store, permission: 'warehouse:read' },
      { title: 'Stock', href: '/inventory', icon: Warehouse, permission: 'inventory:read' },
      { title: 'Reservations', href: '/inventory/reservations', icon: ClipboardList, permission: 'inventory:read' },
      { title: 'Transfers', href: '/inventory/transfers', icon: ArrowLeftRight, permission: 'inventory:write' },
      { title: 'Purchase Orders', href: '/inventory/purchase-orders', icon: FileText, permission: 'inventory:write' },
      { title: 'Suppliers', href: '/inventory/suppliers', icon: Building2, permission: 'inventory:read' },
      { title: 'Barcode', href: '/inventory/barcode', icon: ScanBarcode, permission: 'inventory:read' },
      { title: 'Fulfillment', href: '/fulfillment', icon: Package, permission: 'orders:ship' },
    ],
  },
  {
    label: 'Orders',
    items: [
      { title: 'Orders', href: '/orders', icon: ShoppingCart, permission: 'orders:read' },
      { title: 'Returns', href: '/returns', icon: FileDown, permission: 'orders:return' },
      { title: 'Refunds', href: '/orders/refunds', icon: CircleDollarSign, permission: 'orders:read' },
      { title: 'Shipments', href: '/fulfillment', icon: Truck, permission: 'orders:ship' },
      { title: 'Tracking', href: '/orders/tracking', icon: Search, permission: 'orders:read' },
      { title: 'OMS Analytics', href: '/oms', icon: Activity, permission: 'orders:read' },
    ],
  },
  {
    label: 'Customers',
    items: [
      { title: 'Customers', href: '/customers', icon: Users },
      { title: 'Customer Groups', href: '/customers/groups', icon: Users },
      { title: 'Addresses', href: '/customers/addresses', icon: Home },
      { title: 'Wishlist', href: '/cx/wishlist', icon: Star, permission: 'cx:read' },
      { title: 'CX Hub', href: '/cx', icon: Sparkles, permission: 'cx:read' },
      { title: 'Recommendations', href: '/cx/recommendations', icon: TrendingUp, permission: 'cx:read' },
      { title: 'Gift Finder', href: '/cx/gift-finder', icon: Gift, permission: 'cx:read' },
      { title: 'Preferences', href: '/cx/preferences', icon: Settings, permission: 'cx:read' },
      { title: 'Behavior', href: '/cx/behavior', icon: Activity, permission: 'cx:read' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'Marketing Hub', href: '/marketing', icon: Megaphone, permission: 'marketing:read' },
      { title: 'Coupons', href: '/marketing/coupons', icon: Ticket, permission: 'marketing:read' },
      { title: 'Promotions', href: '/marketing/promotions', icon: Percent, permission: 'marketing:read' },
      { title: 'Campaigns', href: '/marketing/campaigns', icon: Megaphone, permission: 'marketing:read' },
      { title: 'Email Marketing', href: '/marketing/email', icon: Mail, permission: 'marketing:read' },
      { title: 'Notifications', href: '/notifications', icon: Bell },
      { title: 'Referrals', href: '/marketing/referrals', icon: Share2, permission: 'marketing:read' },
      { title: 'A/B Tests', href: '/marketing/ab-tests', icon: GitBranch, permission: 'marketing:read' },
      { title: 'AI Marketing', href: '/marketing/ai', icon: Sparkles, permission: 'marketing:write' },
      { title: 'Marketing Analytics', href: '/marketing/analytics', icon: BarChart3, permission: 'marketing:read' },
    ],
  },
  {
    label: 'AI Platform',
    items: [
      { title: 'AI Dashboard', href: '/ai', icon: Sparkles, permission: 'ai:read' },
      { title: 'AI SEO', href: '/bulk-ai-seo', icon: Search, permission: 'ai:seo:write' },
      { title: 'AI Product Generator', href: '/ai/services', icon: Sparkles, permission: 'ai:write' },
      { title: 'AI Assistant', href: '/ai/services', icon: MessageSquare, permission: 'ai:write' },
      { title: 'AI Analytics', href: '/ai/analytics', icon: BarChart3, permission: 'ai:analytics' },
      { title: 'Prompt Library', href: '/ai/prompts', icon: FileText, permission: 'ai:prompt' },
      { title: 'AI Jobs', href: '/ai/jobs', icon: ListOrdered, permission: 'ai:read' },
    ],
  },
  {
    label: 'Search Engine',
    items: [
      { title: 'Search Analytics', href: '/search-platform', icon: ScanSearch, permission: 'search:read' },
      { title: 'Synonyms', href: '/search-platform/synonyms', icon: Tag, permission: 'search:write' },
      { title: 'Search Index', href: '/search-platform/index', icon: Layers, permission: 'search:write' },
      { title: 'Search Suggestions', href: '/search-platform/suggestions', icon: Search, permission: 'search:read' },
      { title: 'SEO Engine', href: '/seo', icon: Search, permission: 'seo:read' },
    ],
  },
  {
    label: 'Content',
    items: [
      { title: 'CMS Hub', href: '/cms', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Pages', href: '/cms/pages', icon: FileText, permission: 'cms:read' },
      { title: 'Blogs', href: '/blogs', icon: FileText },
      { title: 'FAQ', href: '/cms/faqs', icon: HelpCircle, permission: 'cms:read' },
      { title: 'Banners', href: '/banners', icon: Image },
      { title: 'Merchandising', href: '/content', icon: Layers, permission: 'cms:read' },
      { title: 'Sections', href: '/content/sections', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Age Groups', href: '/content/age-groups', icon: Users, permission: 'cms:read' },
      { title: 'Homepage Builder', href: '/homepage', icon: Home },
      { title: 'Templates', href: '/cms/templates', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Menus', href: '/cms/menus', icon: ListOrdered, permission: 'cms:read' },
      { title: 'Widgets', href: '/cms/widgets', icon: Puzzle, permission: 'cms:read' },
      { title: 'Policies', href: '/cms/policies', icon: Shield, permission: 'cms:read' },
      { title: 'Footer & Chrome', href: '/cms/site-chrome', icon: Palette, permission: 'cms:read' },
      { title: 'CMS AI', href: '/cms/ai', icon: Sparkles, permission: 'cms:write' },
      { title: 'CMS Analytics', href: '/cms/analytics', icon: BarChart3, permission: 'cms:read' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { title: 'Classic Reports', href: '/reports', icon: BarChart3 },
      { title: 'Revenue', href: '/analytics/sales', icon: CircleDollarSign, permission: 'analytics:read' },
      { title: 'Tax', href: '/settings/tax', icon: Receipt },
      { title: 'Payouts', href: '/sales/payouts', icon: CircleDollarSign },
      { title: 'Coupons (legacy)', href: '/coupons', icon: Ticket },
    ],
  },
  {
    label: 'Settings',
    items: [
      { title: 'General', href: '/settings', icon: Settings },
      { title: 'Shipping', href: '/settings/shipping', icon: Truck },
      { title: 'Payments', href: '/settings/payments', icon: CircleDollarSign },
      { title: 'Tax', href: '/settings/tax', icon: Receipt },
      { title: 'Users', href: '/admins', icon: Users, permission: 'admins:read' },
      { title: 'Roles & Permissions', href: '/roles', icon: Shield, permission: 'rbac:read' },
      { title: 'API Keys', href: '/settings/api-keys', icon: Key },
      { title: 'Webhooks', href: '/settings/webhooks', icon: Webhook },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileText },
      { title: 'Profile', href: '/settings/profile', icon: User },
      { title: 'Security', href: '/settings/security', icon: Lock },
      { title: 'Feature Flags', href: '/settings/feature-flags', icon: Flag, permission: 'system:write' },
    ],
  },
  {
    label: 'System',
    items: [
      { title: 'Performance Hub', href: '/performance', icon: Activity, permission: 'performance:read' },
      { title: 'Cache Platform', href: '/performance/cache', icon: Boxes, permission: 'performance:read' },
      { title: 'Queue Monitor & DLQ', href: '/performance/queues', icon: ListOrdered, permission: 'performance:read' },
      { title: 'Background Jobs', href: '/performance/jobs', icon: ListOrdered, permission: 'performance:read' },
      { title: 'Observability', href: '/performance/observability', icon: Activity, permission: 'performance:read' },
      { title: 'API Metrics', href: '/performance/metrics', icon: BarChart3, permission: 'performance:read' },
      { title: 'System Health', href: '/performance/health', icon: Shield, permission: 'performance:read' },
      { title: 'Security Hub', href: '/security', icon: Shield, permission: 'security:read' },
      { title: 'Security Sessions', href: '/security/sessions', icon: Lock, permission: 'security:read' },
      { title: 'Fraud Dashboard', href: '/security/fraud', icon: Shield, permission: 'fraud:read' },
      { title: 'Quality Hub', href: '/quality', icon: CheckCircle, permission: 'quality:read' },
      { title: 'Test Suites', href: '/quality/tests', icon: ListOrdered, permission: 'quality:read' },
      { title: 'Ops Hub', href: '/ops', icon: Activity, permission: 'ops:read' },
      { title: 'Deployments', href: '/ops/deployments', icon: GitBranch, permission: 'ops:read' },
      { title: 'Incidents', href: '/ops/incidents', icon: Bell, permission: 'ops:read' },
      { title: 'Support Tickets', href: '/support', icon: HelpCircle },
    ],
  },
];

export function canAccessNavItem(
  item: NavItem,
  permissions: string[],
  role?: string,
): boolean {
  if (!item.permission) return true;
  if (role === 'super_admin') return true;
  return permissions.includes(item.permission);
}
