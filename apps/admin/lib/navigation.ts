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
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  Lock,
  MessageSquare,
  Package,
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
  User,
  Users,
  Warehouse,
  Megaphone,
  Percent,
  Puzzle,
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

export const navigation: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { title: 'Analytics Hub', href: '/analytics', icon: Activity, permission: 'analytics:read' },
      { title: 'Executive', href: '/analytics/executive', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Reports', href: '/analytics/reports', icon: FileText, permission: 'analytics:read' },
      { title: 'Forecasts', href: '/analytics/forecasts', icon: TrendingUp, permission: 'analytics:read' },
      { title: 'AI Insights', href: '/analytics/insights', icon: Sparkles, permission: 'analytics:read' },
      { title: 'Alerts', href: '/analytics/alerts', icon: Bell, permission: 'analytics:read' },
      { title: 'Performance', href: '/analytics/performance', icon: Activity, permission: 'analytics:read' },
      { title: 'Classic Reports', href: '/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Inventory & WMS',
    items: [
      { title: 'Inventory', href: '/inventory', icon: Warehouse, permission: 'inventory:read' },
      { title: 'Warehouses', href: '/warehouses', icon: Store, permission: 'warehouse:read' },
      { title: 'Fulfillment', href: '/fulfillment', icon: Package, permission: 'orders:ship' },
      { title: 'Returns', href: '/returns', icon: FileDown, permission: 'orders:return' },
      { title: 'OMS Analytics', href: '/oms', icon: Activity, permission: 'orders:read' },
    ],
  },
  {
    label: 'Commerce',
    items: [
      { title: 'Product Dashboard', href: '/product-dashboard', icon: LayoutDashboard },
      { title: 'Product Analytics', href: '/product-analytics', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Validation', href: '/validation-dashboard', icon: Shield, permission: 'plm:read' },
      { title: 'Relationships', href: '/product-relationships', icon: GitBranch, permission: 'plm:write' },
      { title: 'Import Products', href: '/import-products', icon: FileUp, permission: 'plm:bulk' },
      { title: 'Export Products', href: '/export-products', icon: FileDown, permission: 'plm:bulk' },
      { title: 'Approval Queue', href: '/approval-queue', icon: Shield, permission: 'plm:approve' },
      { title: 'Publishing', href: '/publishing', icon: Package, permission: 'plm:publish' },
      { title: 'Bulk Operations', href: '/bulk-operations', icon: Boxes, permission: 'plm:bulk' },
      { title: 'Orders', href: '/orders', icon: ShoppingCart, permission: 'orders:read' },
      { title: 'Products', href: '/products', icon: Package },
      { title: 'Categories', href: '/categories', icon: FolderTree },
      { title: 'Brands', href: '/brands', icon: Store },
      { title: 'Collections', href: '/collections', icon: Boxes },
      { title: 'Discovery', href: '/discovery', icon: Gift },
      { title: 'Coupons', href: '/coupons', icon: Ticket },
    ],
  },
  {
    label: 'Customers',
    items: [
      { title: 'Customers', href: '/customers', icon: Users },
      { title: 'CX Hub', href: '/cx', icon: Sparkles, permission: 'cx:read' },
      { title: 'Recommendations', href: '/cx/recommendations', icon: TrendingUp, permission: 'cx:read' },
      { title: 'Gift Finder', href: '/cx/gift-finder', icon: Gift, permission: 'cx:read' },
      { title: 'Wishlist Analytics', href: '/cx/wishlist', icon: Star, permission: 'cx:read' },
      { title: 'Preferences', href: '/cx/preferences', icon: Settings, permission: 'cx:read' },
      { title: 'Behavior', href: '/cx/behavior', icon: Activity, permission: 'cx:read' },
      { title: 'CX Performance', href: '/cx/performance', icon: BarChart3, permission: 'cx:read' },
      { title: 'Reviews', href: '/reviews', icon: Star },
    ],
  },
  {
    label: 'Content',
    items: [
      { title: 'CMS Hub', href: '/cms', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Pages', href: '/cms/pages', icon: FileText, permission: 'cms:read' },
      { title: 'Templates', href: '/cms/templates', icon: LayoutTemplate, permission: 'cms:read' },
      { title: 'Menus', href: '/cms/menus', icon: ListOrdered, permission: 'cms:read' },
      { title: 'Widgets', href: '/cms/widgets', icon: Puzzle, permission: 'cms:read' },
      { title: 'FAQs', href: '/cms/faqs', icon: HelpCircle, permission: 'cms:read' },
      { title: 'Policies', href: '/cms/policies', icon: Shield, permission: 'cms:read' },
      { title: 'CMS AI', href: '/cms/ai', icon: Sparkles, permission: 'cms:write' },
      { title: 'CMS Analytics', href: '/cms/analytics', icon: BarChart3, permission: 'cms:read' },
      { title: 'CMS Audit', href: '/cms/audit', icon: Activity, permission: 'cms:read' },
      { title: 'Homepage', href: '/homepage', icon: Home },
      { title: 'Banners', href: '/banners', icon: Image },
      { title: 'Blogs', href: '/blogs', icon: FileText },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'Marketing Hub', href: '/marketing', icon: Megaphone, permission: 'marketing:read' },
      { title: 'Coupons', href: '/marketing/coupons', icon: Ticket, permission: 'marketing:read' },
      { title: 'Promotions', href: '/marketing/promotions', icon: Percent, permission: 'marketing:read' },
      { title: 'Analytics', href: '/marketing/analytics', icon: BarChart3, permission: 'marketing:read' },
      { title: 'A/B Tests', href: '/marketing/ab-tests', icon: GitBranch, permission: 'marketing:read' },
      { title: 'AI Marketing', href: '/marketing/ai', icon: Sparkles, permission: 'marketing:write' },
      { title: 'SEO Engine', href: '/seo', icon: Search, permission: 'seo:read' },
      { title: 'Search Platform', href: '/search-platform', icon: ScanSearch, permission: 'search:read' },
      { title: 'Notifications', href: '/notifications', icon: Bell },
    ],
  },
  {
    label: 'Support',
    items: [{ title: 'Support Tickets', href: '/support', icon: HelpCircle }],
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
      { title: 'Benchmarks & Load', href: '/performance/benchmark', icon: TrendingUp, permission: 'performance:read' },
      { title: 'Capacity Planning', href: '/performance/capacity', icon: BarChart3, permission: 'performance:read' },
      { title: 'Security Hub', href: '/security', icon: Shield, permission: 'security:read' },
      { title: 'Security Sessions', href: '/security/sessions', icon: Lock, permission: 'security:read' },
      { title: 'Security Audit', href: '/security/audit', icon: FileText, permission: 'security:read' },
      { title: 'Permissions Catalog', href: '/security/permissions', icon: Shield, permission: 'security:read' },
      { title: 'Fraud Dashboard', href: '/security/fraud', icon: Shield, permission: 'fraud:read' },
      { title: 'Threat Detection', href: '/security/threats', icon: Activity, permission: 'security:read' },
      { title: 'Compliance Center', href: '/security/compliance', icon: FileText, permission: 'compliance:read' },
      { title: 'Pen Test / OWASP', href: '/security/pen-test', icon: Shield, permission: 'security:read' },
      { title: 'Quality Hub', href: '/quality', icon: CheckCircle, permission: 'quality:read' },
      { title: 'Test Suites', href: '/quality/tests', icon: ListOrdered, permission: 'quality:read' },
      { title: 'Coverage', href: '/quality/coverage', icon: BarChart3, permission: 'quality:read' },
      { title: 'Lighthouse', href: '/quality/lighthouse', icon: Activity, permission: 'quality:read' },
      { title: 'Quality Gates', href: '/quality/gates', icon: Shield, permission: 'quality:read' },
      { title: 'Contracts', href: '/quality/contracts', icon: FileText, permission: 'quality:read' },
      { title: 'Ops Hub', href: '/ops', icon: Activity, permission: 'ops:read' },
      { title: 'Deployments', href: '/ops/deployments', icon: GitBranch, permission: 'ops:read' },
      { title: 'Ops Health', href: '/ops/health', icon: Shield, permission: 'ops:read' },
      { title: 'Backups', href: '/ops/backups', icon: Boxes, permission: 'ops:read' },
      { title: 'Incidents', href: '/ops/incidents', icon: Bell, permission: 'ops:read' },
      { title: 'Ops Alerts', href: '/ops/alerts', icon: Bell, permission: 'ops:read' },
      { title: 'Media Library', href: '/media', icon: LayoutTemplate },
      { title: 'AI Platform', href: '/ai', icon: Sparkles, permission: 'ai:read' },
      { title: 'Prompt Library', href: '/ai/prompts', icon: FileText, permission: 'ai:prompt' },
      { title: 'AI Jobs', href: '/ai/jobs', icon: ListOrdered, permission: 'ai:read' },
      { title: 'AI Services', href: '/ai/services', icon: Sparkles, permission: 'ai:write' },
      { title: 'AI Analytics', href: '/ai/analytics', icon: BarChart3, permission: 'ai:analytics' },
      { title: 'Settings', href: '/settings', icon: Settings },
      { title: 'Profile', href: '/settings/profile', icon: User },
      { title: 'Security', href: '/settings/security', icon: Lock },
      { title: 'Roles', href: '/roles', icon: Shield, permission: 'rbac:read' },
      { title: 'Admins', href: '/admins', icon: Users, permission: 'admins:read' },
      {
        title: 'Feature Flags',
        href: '/settings/feature-flags',
        icon: Flag,
        permission: 'system:write',
      },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileText },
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
