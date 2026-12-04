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
  /** Stable key used to persist the expanded/collapsed state of the group. */
  id: string;
  /** Shown beside the group label and in the collapsed icon rail. */
  icon: LucideIcon;
  items: NavItem[];
}

/**
 * Enterprise admin module registry → sidebar.
 * Do not remove modules; re-home under the correct group instead.
 */
export const navigation: NavGroup[] = [
  {
    label: 'Dashboard',
    id: 'dashboard',
    icon: LayoutDashboard,
    items: [
      { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { title: 'Analytics Hub', href: '/analytics', icon: Activity, permission: 'analytics:read' },
      { title: 'Executive', href: '/analytics/executive', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Reports', href: '/analytics/reports', icon: FileText, permission: 'analytics:read' },
      { title: 'Forecasts', href: '/analytics/forecasts', icon: TrendingUp, permission: 'analytics:read' },
      { title: 'AI Insights', href: '/analytics/insights', icon: Sparkles, permission: 'analytics:read' },
      { title: 'Alerts', href: '/analytics/alerts', icon: Bell, permission: 'analytics:read' },
      { title: 'Classic Reports', href: '/reports', icon: BarChart3, permission: 'analytics:read' },
    ],
  },
  {
    label: 'Catalog Management',
    id: 'catalog',
    icon: Layers,
    items: [
      { title: 'Catalog Hub', href: '/catalog', icon: Layers, permission: 'plm:read' },
      { title: 'Product Types', href: '/catalog/product-types', icon: Puzzle, permission: 'plm:read' },
      { title: 'Attribute Groups', href: '/catalog/attribute-groups', icon: FolderTree, permission: 'plm:read' },
      { title: 'Attributes', href: '/catalog/attributes', icon: Palette, permission: 'plm:read' },
      { title: 'Attribute Sets', href: '/catalog/attribute-sets', icon: Boxes, permission: 'plm:read' },
      { title: 'Templates', href: '/catalog/templates', icon: LayoutTemplate, permission: 'plm:read' },
      { title: 'Catalog Rules', href: '/catalog/rules', icon: ClipboardList, permission: 'plm:read' },
      { title: 'Brands', href: '/brands', icon: Store, permission: 'catalog:read' },
      { title: 'Categories', href: '/categories', icon: FolderTree, permission: 'catalog:read' },
    ],
  },
  {
    label: 'Product Management',
    id: 'products',
    icon: Package,
    items: [
      // `permission` must name what the page's API call actually requires, not
      // what the page is about. Both of these read the PLM product endpoints,
      // so an admin without `plm:read` was shown a link that loaded a shell and
      // then filled its table with a 403 — the least legible way to be denied.
      { title: 'Product Dashboard', href: '/product-dashboard', icon: LayoutDashboard, permission: 'plm:read' },
      { title: 'Products', href: '/products', icon: Package, permission: 'plm:read' },
      { title: 'Collections', href: '/collections', icon: Boxes, permission: 'catalog:read' },
      { title: 'Variants', href: '/variants', icon: Layers, permission: 'variants:read' },
      { title: 'Reviews', href: '/reviews', icon: Star, permission: 'reviews:read' },
      { title: 'Product Approval', href: '/approval-queue', icon: Shield, permission: 'plm:approve' },
      { title: 'Product Validation', href: '/validation-dashboard', icon: CheckCircle, permission: 'plm:read' },
      { title: 'Media Library', href: '/media', icon: Image, permission: 'media:read' },
      { title: 'Product Analytics', href: '/product-analytics', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Relationships', href: '/product-relationships', icon: GitBranch, permission: 'plm:write' },
      { title: 'Publishing', href: '/publishing', icon: Package, permission: 'plm:publish' },
      { title: 'Import', href: '/import-products', icon: FileUp, permission: 'plm:bulk' },
      { title: 'Export', href: '/export-products', icon: FileDown, permission: 'plm:bulk' },
      { title: 'Bulk Operations', href: '/bulk-operations', icon: Boxes, permission: 'plm:bulk' },
      { title: 'Discovery', href: '/discovery', icon: Gift, permission: 'catalog:read' },
    ],
  },
  {
    label: 'Inventory',
    id: 'inventory',
    icon: Warehouse,
    items: [
      { title: 'Warehouses', href: '/warehouses', icon: Store, permission: 'warehouse:read' },
      { title: 'Stock', href: '/inventory', icon: Warehouse, permission: 'inventory:read' },
      { title: 'Reservations', href: '/inventory/reservations', icon: ClipboardList, permission: 'inventory:read' },
      { title: 'Transfers', href: '/inventory/transfers', icon: ArrowLeftRight, permission: 'inventory:write' },
      { title: 'Purchase Orders', href: '/inventory/purchase-orders', icon: FileText, permission: 'inventory:write' },
      { title: 'Suppliers', href: '/inventory/suppliers', icon: Building2, permission: 'inventory:read' },
      { title: 'Barcode', href: '/inventory/barcode', icon: ScanBarcode, permission: 'inventory:read' },
    ],
  },
  {
    label: 'Orders',
    id: 'orders',
    icon: ShoppingCart,
    items: [
      { title: 'Orders', href: '/orders', icon: ShoppingCart, permission: 'orders:read' },
      { title: 'Returns', href: '/returns', icon: FileDown, permission: 'orders:return' },
      { title: 'Refunds', href: '/orders/refunds', icon: CircleDollarSign, permission: 'orders:read' },
      { title: 'Shipments', href: '/fulfillment', icon: Truck, permission: 'orders:ship' },
      { title: 'Shipping hub', href: '/shipping', icon: Truck, permission: 'shipping:write' },
      { title: 'Tracking', href: '/orders/tracking', icon: Search, permission: 'orders:read' },
      { title: 'OMS Analytics', href: '/oms', icon: Activity, permission: 'orders:read' },
    ],
  },
  {
    label: 'Customers',
    id: 'customers',
    icon: Users,
    items: [
      { title: 'Customers', href: '/customers', icon: Users, permission: 'customers:read' },
      { title: 'Customer Groups', href: '/customers/groups', icon: Users, permission: 'customers:read' },
      { title: 'Addresses', href: '/customers/addresses', icon: Home, permission: 'customers:read' },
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
    id: 'marketing',
    icon: Megaphone,
    items: [
      { title: 'Marketing Hub', href: '/marketing', icon: Megaphone, permission: 'marketing:read' },
      { title: 'Coupons', href: '/marketing/coupons', icon: Ticket, permission: 'marketing:read' },
      { title: 'Promotions', href: '/marketing/promotions', icon: Percent, permission: 'marketing:read' },
      { title: 'Campaigns', href: '/marketing/campaigns', icon: Megaphone, permission: 'marketing:read' },
      { title: 'Email Marketing', href: '/marketing/email', icon: Mail, permission: 'marketing:read' },
      { title: 'Notifications', href: '/notifications', icon: Bell, permission: 'notifications:write' },
      { title: 'Referrals', href: '/marketing/referrals', icon: Share2, permission: 'marketing:read' },
      { title: 'A/B Tests', href: '/marketing/ab-tests', icon: GitBranch, permission: 'marketing:read' },
      { title: 'AI Marketing', href: '/marketing/ai', icon: Sparkles, permission: 'marketing:write' },
      { title: 'Marketing Analytics', href: '/marketing/analytics', icon: BarChart3, permission: 'marketing:read' },
    ],
  },
  {
    label: 'AI Platform',
    id: 'ai',
    icon: Sparkles,
    items: [
      { title: 'AI Dashboard', href: '/ai', icon: Sparkles, permission: 'ai:read' },
      { title: 'AI SEO', href: '/bulk-ai-seo', icon: Search, permission: 'ai:seo:write' },
      { title: 'AI drafts', href: '/ai/claude-drafts', icon: Sparkles, permission: 'ai:read' },
      { title: 'AI alt text', href: '/bulk-ai-seo/alt-text', icon: Sparkles, permission: 'ai:read' },
      { title: 'AI Settings', href: '/ai/settings', icon: Settings, permission: 'ai:provider' },
      { title: 'AI Services', href: '/ai/services', icon: MessageSquare, permission: 'ai:write' },
      { title: 'AI Analytics', href: '/ai/analytics', icon: BarChart3, permission: 'ai:analytics' },
      { title: 'Prompt Library', href: '/ai/prompts', icon: FileText, permission: 'ai:prompt' },
      { title: 'AI Jobs', href: '/ai/jobs', icon: ListOrdered, permission: 'ai:read' },
    ],
  },
  {
    label: 'Search Engine',
    id: 'search',
    icon: ScanSearch,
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
    id: 'content',
    icon: LayoutTemplate,
    items: [
      { title: 'CMS Hub', href: '/cms', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Pages', href: '/cms/pages', icon: FileText, permission: 'cms:read' },
      { title: 'Blogs', href: '/blogs', icon: FileText, permission: 'cms:read' },
      { title: 'FAQ', href: '/cms/faqs', icon: HelpCircle, permission: 'cms:read' },
      { title: 'Banners', href: '/banners', icon: Image, permission: 'cms:read' },
      { title: 'Merchandising', href: '/content', icon: Layers, permission: 'cms:read' },
      { title: 'Sections', href: '/content/sections', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Age Groups', href: '/content/age-groups', icon: Users, permission: 'cms:read' },
      { title: 'Homepage Builder', href: '/homepage', icon: Home, permission: 'cms:read' },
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
    id: 'sales',
    icon: CircleDollarSign,
    items: [
      { title: 'Revenue', href: '/analytics/sales', icon: CircleDollarSign, permission: 'analytics:read' },
      { title: 'Payouts', href: '/sales/payouts', icon: CircleDollarSign, permission: 'orders:read' },
      { title: 'Coupons (legacy)', href: '/coupons', icon: Ticket, permission: 'marketing:read' },
    ],
  },
  {
    label: 'Settings',
    id: 'settings',
    icon: Settings,
    items: [
      { title: 'General', href: '/settings', icon: Settings, permission: 'settings:read' },
      { title: 'Shipping', href: '/settings/shipping', icon: Truck, permission: 'settings:read' },
      { title: 'Payments', href: '/settings/payments', icon: CircleDollarSign, permission: 'settings:write' },
      { title: 'Tax', href: '/settings/tax', icon: Receipt, permission: 'settings:write' },
      { title: 'Users', href: '/admins', icon: Users, permission: 'admins:read' },
      { title: 'Roles & Permissions', href: '/roles', icon: Shield, permission: 'rbac:read' },
      { title: 'API Keys', href: '/settings/api-keys', icon: Key, permission: 'settings:write' },
      { title: 'Webhooks', href: '/settings/webhooks', icon: Webhook, permission: 'settings:write' },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileText, permission: 'audit:read' },
      { title: 'Profile', href: '/settings/profile', icon: User },
      { title: 'Security', href: '/settings/security', icon: Lock, permission: 'security:read' },
      { title: 'Feature Flags', href: '/settings/feature-flags', icon: Flag, permission: 'system:write' },
    ],
  },
  {
    label: 'System',
    id: 'system',
    icon: Activity,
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
      { title: 'Support Tickets', href: '/support', icon: HelpCircle, permission: 'support:read' },
    ],
  },
];

export function canAccessNavItem(
  item: NavItem,
  permissions: string[],
  role?: string,
): boolean {
  if (!item.permission) return true;
  // super_admin short-circuits here exactly as RbacService does server-side:
  // the role is treated as holding every permission rather than being granted
  // them row by row, so a permission added tomorrow needs no backfill.
  if (role === 'super_admin') return true;
  return permissions.includes(item.permission);
}

/** Every permitted nav item, flattened, with its owning group. */
export function flattenNavigation(
  permissions: string[],
  role?: string,
): Array<NavItem & { group: string; groupId: string }> {
  const out: Array<NavItem & { group: string; groupId: string }> = [];
  for (const group of navigation) {
    for (const item of group.items) {
      if (canAccessNavItem(item, permissions, role)) {
        out.push({ ...item, group: group.label, groupId: group.id });
      }
    }
  }
  return out;
}

/**
 * Longest-prefix match so a detail route (`/products/abc`) still resolves to
 * the `Products` entry rather than falling through to nothing.
 */
export function findNavMatch(
  pathname: string,
): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  let bestLength = -1;
  for (const group of navigation) {
    for (const item of group.items) {
      const exact = pathname === item.href;
      const nested = pathname.startsWith(`${item.href}/`);
      if (!exact && !nested) continue;
      if (item.href.length > bestLength) {
        bestLength = item.href.length;
        best = { group, item };
      }
    }
  }
  return best;
}

export interface Crumb {
  label: string;
  href?: string;
}

const CRUMB_LABEL_OVERRIDES: Record<string, string> = {
  new: 'New',
  edit: 'Edit',
  preview: 'Preview',
};

function titleiseSegment(segment: string): string {
  if (CRUMB_LABEL_OVERRIDES[segment]) return CRUMB_LABEL_OVERRIDES[segment]!;
  // Opaque ids (uuid, cuid, numeric) read as noise in a breadcrumb.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(segment) || /^\d+$/.test(segment)) return 'Detail';
  if (segment.length > 20 && !segment.includes('-')) return 'Detail';
  return segment
    .split('-')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/**
 * Breadcrumbs for the topbar: group → registered page → any extra path
 * segments beyond the registered route.
 */
export function buildBreadcrumbs(pathname: string): Crumb[] {
  const match = findNavMatch(pathname);
  if (!match) {
    const segments = pathname.split('/').filter(Boolean);
    return segments.map((segment, i) => ({
      label: titleiseSegment(segment),
      href: i < segments.length - 1 ? `/${segments.slice(0, i + 1).join('/')}` : undefined,
    }));
  }

  const crumbs: Crumb[] = [];
  // "Dashboard › Dashboard" reads as a bug, so a group whose name repeats the
  // page it owns contributes nothing.
  if (match.group.label.toLowerCase() !== match.item.title.toLowerCase()) {
    crumbs.push({ label: match.group.label });
  }
  crumbs.push({
    label: match.item.title,
    href: pathname === match.item.href ? undefined : match.item.href,
  });

  const rest = pathname.slice(match.item.href.length).split('/').filter(Boolean);
  rest.forEach((segment, i) => {
    crumbs.push({
      label: titleiseSegment(segment),
      href:
        i < rest.length - 1
          ? `${match.item.href}/${rest.slice(0, i + 1).join('/')}`
          : undefined,
    });
  });

  return crumbs;
}
